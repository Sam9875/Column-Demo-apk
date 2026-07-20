/**
 * Real v3 integration for the phone demo.
 *
 * Modes (highest priority first):
 *   1. API  — ?v3api=http://host:port  (live TwoTowerV3 + v4)
 *   2. Bundle — window.COLUMN_V3_BUNDLE from v3_bundle.js (precomputed real scores)
 *   3. Proxy — preference scores in engine.js (offline stand-in)
 */
(function () {
  "use strict";

  function qs(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      return null;
    }
  }

  var apiBase =
    qs("v3api") ||
    (typeof localStorage !== "undefined" && localStorage.getItem("COLUMN_V3_API")) ||
    "";
  if (apiBase) apiBase = String(apiBase).replace(/\/$/, "");

  var state = {
    apiBase: apiBase,
    apiHealth: null,
    bundle: null,
  };

  function getBundle() {
    if (state.bundle) return state.bundle;
    if (window.COLUMN_V3_BUNDLE && window.COLUMN_V3_BUNDLE.v3Mode === "real") {
      state.bundle = window.COLUMN_V3_BUNDLE;
      return state.bundle;
    }
    return null;
  }

  function bundleUsers() {
    var b = getBundle();
    return b && b.users ? b.users : [];
  }

  function bundleArticlesById() {
    var b = getBundle();
    var map = {};
    if (b && b.articles) {
      for (var i = 0; i < b.articles.length; i++) {
        map[b.articles[i].id] = b.articles[i];
      }
    }
    return map;
  }

  function hasRealV3Users() {
    return bundleUsers().length > 0;
  }

  function getDemoUsersMerged(fallbackUsers) {
    var real = bundleUsers().map(function (u) {
      return {
        id: u.id,
        name: u.name,
        subtitle: u.subtitle || "Real v3 warm user",
        historyLen: u.historyLen || (u.history && u.history.length) || 0,
        prefs: u.prefs || { topics: [], places: [], publishers: [], balance: "half" },
        history: u.history || [],
        v3Mode: "real",
        user_idx: u.user_idx,
        user_id: u.user_id,
        history_item_idx: u.history_item_idx,
        history_ts: u.history_ts,
        precomputedFeed: u.feed,
      };
    });
    // Real v3 users first, then classic proxy demos
    return real.concat(fallbackUsers || []);
  }

  function modeLabel() {
    if (state.apiHealth && state.apiHealth.v3_loaded) return "api";
    if (getBundle()) return "bundle";
    return "proxy";
  }

  function probeApi() {
    if (!state.apiBase) {
      return Promise.resolve(null);
    }
    return fetch(state.apiBase + "/health")
      .then(function (r) {
        return r.json();
      })
      .then(function (h) {
        state.apiHealth = h;
        console.log("[v3] API health", h);
        return h;
      })
      .catch(function (err) {
        console.warn("[v3] API unreachable", err);
        state.apiHealth = { ok: false, error: String(err) };
        return state.apiHealth;
      });
  }

  /**
   * Build warm feed preferring real v3.
   * Returns a Promise that resolves to a feed result object.
   */
  function buildWarmFeedAsync(user, limit, v4Config, excludeIds, options, engine) {
    limit = limit || 12;
    v4Config = v4Config || {};
    excludeIds = excludeIds || [];
    options = options || {};

    // 1) Precomputed real feed on the user / bundle
    if (user && user.precomputedFeed && user.precomputedFeed.items) {
      return Promise.resolve(cloneFeed(user.precomputedFeed, excludeIds, options, limit));
    }
    var bUsers = bundleUsers();
    for (var i = 0; i < bUsers.length; i++) {
      if (bUsers[i].id === user.id && bUsers[i].feed) {
        return Promise.resolve(cloneFeed(bUsers[i].feed, excludeIds, options, limit));
      }
    }

    // 2) Live API when we have production item indices on the user
    if (
      state.apiBase &&
      state.apiHealth &&
      state.apiHealth.v3_loaded &&
      user.history_item_idx &&
      user.history_item_idx.length
    ) {
      return rankViaApi(user, limit, v4Config, excludeIds, options).catch(function (err) {
        console.warn("[v3] API rank failed, falling back to proxy", err);
        return engine.buildWarmFeed(user, limit, v4Config, excludeIds, options);
      });
    }

    // 3) Proxy stand-in
    var feed = engine.buildWarmFeed(user, limit, v4Config, excludeIds, options);
    if (feed && feed.pipeline) {
      feed.pipeline.v3Mode = "proxy";
      feed.v3Mode = "proxy";
    }
    return Promise.resolve(feed);
  }

  function cloneFeed(feed, excludeIds, options, limit) {
    var exclude = {};
    (excludeIds || []).forEach(function (id) {
      exclude[id] = true;
    });
    var deprioritize = {};
    (options.deprioritizeIds || []).forEach(function (id) {
      deprioritize[id] = true;
    });
    var items = (feed.items || []).filter(function (it) {
      return !exclude[it.id];
    });
    // refresh: rotate window slightly
    var seed = Number(options.refreshSeed) || 0;
    if (seed > 0 && items.length > 2) {
      var start = (seed * 2) % items.length;
      items = items.slice(start).concat(items.slice(0, start));
      // demote previously shown
      items.sort(function (a, b) {
        var da = deprioritize[a.id] ? 1 : 0;
        var db = deprioritize[b.id] ? 1 : 0;
        return da - db;
      });
    }
    items = items.slice(0, limit).map(function (it, idx) {
      var copy = Object.assign({}, it);
      copy.rank = idx + 1;
      if (!copy.signal) copy.signal = "warm_v3_real";
      return copy;
    });
    var pipeline = Object.assign({}, feed.pipeline || {});
    pipeline.v3Mode = "real";
    pipeline.refreshSeed = seed;
    if (!pipeline.honesty) {
      pipeline.honesty =
        "Warm scores from trained TwoTowerV3 (precomputed bundle). v4 already applied at export.";
    }
    return {
      path: "warm",
      pathLabel: feed.pathLabel || "Warm → real v3 two-tower → v4",
      v3Mode: "real",
      items: items,
      pipeline: pipeline,
    };
  }

  function rankViaApi(user, limit, v4Config, excludeIds, options) {
    var articlesMap = bundleArticlesById();
    var candidates = [];
    // Prefer bundle catalog (has item_idx); else nothing useful for real v3
    Object.keys(articlesMap).forEach(function (id) {
      if ((excludeIds || []).indexOf(id) >= 0) return;
      if ((user.history || []).indexOf(id) >= 0) return;
      var a = articlesMap[id];
      if (!a.item_idx) return;
      candidates.push({
        id: a.id,
        item_idx: a.item_idx,
        title: a.title,
        summary: a.summary || a.dek || "",
        publisher: a.publisher,
        theme: a.theme,
        place: a.place,
        hours_ago: a.hours_ago,
        image: a.image || "",
        url: a.url || "",
      });
    });
    if (!candidates.length) {
      return Promise.reject(new Error("no candidates with item_idx"));
    }

    var body = {
      hist_item_idx: user.history_item_idx || [],
      hist_ts: user.history_ts || [],
      candidates: candidates,
      user_id: user.user_id || "",
      user_idx: user.user_idx || 0,
      user_name: user.name || "",
      top_k: limit,
      v4: {
        lambda_mmr: v4Config.lambdaMmr,
        freshness_weight: v4Config.freshnessWeight,
        max_per_publisher: v4Config.maxPerPublisher,
        max_per_theme: v4Config.maxPerTheme,
        enable_freshness: v4Config.enableFreshness,
        enable_mmr: v4Config.enableMmr,
        enable_caps: v4Config.enableCaps,
      },
    };

    return fetch(state.apiBase + "/rank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (r) {
      if (!r.ok) throw new Error("rank HTTP " + r.status);
      return r.json();
    });
  }

  function statusText() {
    var m = modeLabel();
    if (m === "api" && state.apiHealth) {
      var auc = state.apiHealth.val_auc;
      return "v3 real (API" + (auc != null ? ", auc=" + Number(auc).toFixed(3) : "") + ")";
    }
    if (m === "bundle") {
      var b = getBundle();
      var ba = b && b.val_auc != null ? Number(b.val_auc).toFixed(3) : "?";
      return "v3 real (bundle, auc=" + ba + ")";
    }
    return "v3 proxy (offline stand-in)";
  }

  window.COLUMN_V3 = {
    getBundle: getBundle,
    bundleUsers: bundleUsers,
    hasRealV3Users: hasRealV3Users,
    getDemoUsersMerged: getDemoUsersMerged,
    modeLabel: modeLabel,
    probeApi: probeApi,
    buildWarmFeedAsync: buildWarmFeedAsync,
    statusText: statusText,
    state: state,
  };
})();
