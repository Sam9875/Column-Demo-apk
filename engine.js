(function () {
  "use strict";
  /**
 * Thesis ranking engine (cold slots + warm scores + v4 re-rank) with pipeline traces.
 */

var SURVEY_RULE = window.COLUMN_CATALOG.SURVEY_RULE;
  var getArticles = window.COLUMN_CATALOG.getArticles;
  var articleById = window.COLUMN_CATALOG.articleById;

function freshnessBoost(ts, refTs, halfLifeDays = 7) {
  const ageDays = Math.max(0, (refTs - ts) / 86400);
  const decay = Math.exp(-ageDays / Math.max(halfLifeDays, 1e-6));
  return 1 + decay;
}

function attributeSimilarity(a, b) {
  if (a.publisher && a.publisher === b.publisher) return 1.0;
  if (a.theme && a.theme === b.theme) return 0.55;
  return 0.0;
}

function mmrOrder(items, relevance, lambda = 0.7) {
  const n = items.length;
  if (!n) return [];
  const remaining = new Set([...Array(n).keys()]);
  const selected = [];
  while (remaining.size && selected.length < n) {
    let bestI = null;
    let bestVal = -1e18;
    for (const i of remaining) {
      let mmrVal;
      if (!selected.length) mmrVal = relevance[i];
      else {
        let maxSim = 0;
        for (const j of selected) {
          maxSim = Math.max(maxSim, attributeSimilarity(items[i], items[j]));
        }
        mmrVal = lambda * relevance[i] - (1 - lambda) * maxSim;
      }
      if (mmrVal > bestVal) {
        bestVal = mmrVal;
        bestI = i;
      }
    }
    selected.push(bestI);
    remaining.delete(bestI);
  }
  return selected;
}

function applyCaps(order, items, maxPerPub = 2, maxPerTheme = 3, topK = 12) {
  const head = order.slice(0, topK);
  const tail = order.slice(topK);
  const picked = [];
  const deferred = [];
  const pubCounts = {};
  const themeCounts = {};
  const decisions = [];

  for (const idx of head) {
    const pub = items[idx].publisher || "__none__";
    const theme = items[idx].theme || "__none__";
    if ((pubCounts[pub] || 0) >= maxPerPub || (themeCounts[theme] || 0) >= maxPerTheme) {
      deferred.push(idx);
      decisions.push({ articleId: items[idx].id, action: "defer", reason: "cap hit" });
      continue;
    }
    picked.push(idx);
    pubCounts[pub] = (pubCounts[pub] || 0) + 1;
    themeCounts[theme] = (themeCounts[theme] || 0) + 1;
    decisions.push({ articleId: items[idx].id, action: "keep", reason: "within caps" });
  }
  for (const idx of deferred) {
    if (picked.length >= topK) break;
    picked.push(idx);
    decisions.push({ articleId: items[idx].id, action: "append_deferred", reason: "fill top-k" });
  }
  return { order: picked.concat(tail), decisions };
}

function scoreArticle(article, prefs, historyIds) {
  const pop = Number(article.popularity) || 0;
  const components = {
    popularity: 0.15 * pop,
    topic: 0,
    place: 0,
    publisher: 0,
    historyTheme: 0,
    balanceAdj: 0,
  };
  const reasons = [];
  const topics = prefs.topics || [];
  const places = prefs.places || [];
  const publishers = prefs.publishers || [];
  const balance = prefs.balance || "half";

  if (topics.includes(article.theme)) {
    components.topic = 0.35;
    reasons.push(`topic: ${article.theme}`);
  }
  if (places.includes(article.place)) {
    components.place = 0.2;
    reasons.push(`place: ${article.place}`);
  }
  if (publishers.includes(article.publisher)) {
    components.publisher = 0.2;
    reasons.push(`publisher: ${article.publisher}`);
  }

  const histThemes = new Set(
    historyIds.map((id) => articleById(id)?.theme).filter(Boolean)
  );
  if (histThemes.has(article.theme)) {
    components.historyTheme = 0.12;
    reasons.push("similar to recent reads");
  }

  let base =
    components.popularity +
    components.topic +
    components.place +
    components.publisher +
    components.historyTheme;
  let score = base;
  const nMatches = ["topic", "place", "publisher"].filter((k) => components[k] > 0).length;

  if (balance === "discovery" && nMatches >= 2) {
    components.balanceAdj = -0.08 * base;
    score = base + components.balanceAdj;
    reasons.push("discovery balance soft-downweight");
  } else if (balance === "mostly_mine" && nMatches === 0) {
    components.balanceAdj = -0.25 * base;
    score = base + components.balanceAdj;
    reasons.push("mostly_mine downweight off-profile");
  }

  if (!reasons.length) reasons.push("general relevance");
  return { score, components, reasons };
}

function v4Rerank(scoredRows, opts = {}) {
  const {
    lambdaMmr = 0.7,
    freshnessWeight = 0.15,
    maxPerPublisher = 2,
    maxPerTheme = 3,
    topK = 12,
    enableFreshness = true,
    enableMmr = true,
    enableCaps = true,
  } = opts;

  if (!scoredRows.length) {
    return { items: [], stages: {}, config: opts, steps: [], capDecisions: [] };
  }

  const refTs = Math.floor(Date.now() / 1000);
  const articles = scoredRows.map((r) => r.article);
  const relevance = scoredRows.map((r) => {
    const s = r.score;
    const boost = enableFreshness ? freshnessBoost(r.article.ts || refTs, refTs) : 1;
    if (!enableFreshness) return s;
    return s * (1 - freshnessWeight) + s * freshnessWeight * (boost - 1);
  });

  const afterFreshness = scoredRows.map((r, i) => ({
    articleId: r.article.id,
    baseScore: +r.score.toFixed(4),
    relevance: +relevance[i].toFixed(4),
    hoursAgo: r.article.hoursAgo,
  }));

  let order = enableMmr
    ? mmrOrder(articles, relevance, lambdaMmr)
    : [...Array(articles.length).keys()].sort((a, b) => relevance[b] - relevance[a]);

  const afterMmr = order.map((i, rank) => ({
    rank: rank + 1,
    articleId: articles[i].id,
    title: articles[i].title,
    theme: articles[i].theme,
    publisher: articles[i].publisher,
    relevance: +relevance[i].toFixed(4),
  }));

  let capDecisions = [];
  if (enableCaps) {
    const res = applyCaps(order, articles, maxPerPublisher, maxPerTheme, topK);
    order = res.order;
    capDecisions = res.decisions;
  }

  const items = order.slice(0, topK).map((i, rank) => ({
    ...scoredRows[i].article,
    rank: rank + 1,
    score: +scoredRows[i].score.toFixed(4),
    v4Relevance: +relevance[i].toFixed(4),
    components: scoredRows[i].components || {},
    reasons: scoredRows[i].reasons || [],
    signal: scoredRows[i].signal || "warm",
    slot: scoredRows[i].slot,
  }));

  return {
    items,
    stages: {
      scoredInput: scoredRows.map((r) => ({
        articleId: r.article.id,
        title: r.article.title,
        score: +r.score.toFixed(4),
        signal: r.signal,
        components: r.components,
      })),
      afterFreshness,
      afterMmr,
      final: items.map((it) => ({
        rank: it.rank,
        articleId: it.id,
        title: it.title,
        score: it.score,
        signal: it.signal,
      })),
    },
    config: {
      lambdaMmr,
      freshnessWeight,
      maxPerPublisher,
      maxPerTheme,
      topK,
      enableFreshness,
      enableMmr,
      enableCaps,
    },
    capDecisions,
    steps: [
      "preference / slot scores",
      `freshness (on=${enableFreshness}, w=${freshnessWeight})`,
      `MMR diversity (on=${enableMmr}, λ=${lambdaMmr})`,
      `publisher/theme caps (on=${enableCaps})`,
    ],
  };
}

function buildColdFeed(prefs, limit = 12, v4Config = {}, excludeIds = [], options = {}) {
  const articles = getArticles();
  const slotOrder = SURVEY_RULE.slotOrder;
  const used = new Set(excludeIds || []);
  const feedRows = [];
  const slotLog = [];
  const refreshSeed = Number(options.refreshSeed) || 0;
  const deprioritize = new Set(options.deprioritizeIds || []);

  const pick = (pred, signal) => {
    let pool = articles
      .filter((a) => !used.has(a.id) && pred(a))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    if (!pool.length) return null;
    // Soft-push previously shown stories down so Refresh changes the list
    if (deprioritize.size) {
      const fresh = pool.filter((a) => !deprioritize.has(a.id));
      const old = pool.filter((a) => deprioritize.has(a.id));
      pool = fresh.concat(old);
    }
    // Rotate within the pool on each refresh so users see different news
    const idx = pool.length ? (refreshSeed + feedRows.length * 2) % pool.length : 0;
    const a = pool[idx];
    used.add(a.id);
    const reasons = {
      popular: ["Trending", `pop=${Math.round((a.popularity || 0) * 100)}%`],
      theme: ["Matches your topics", a.theme],
      place: ["Matches your places", a.place],
      publisher: ["Preferred publisher", a.publisher],
      surprise: ["Discovery slot", "off-profile variety"],
    }[signal] || ["Recommended"];
    if (refreshSeed > 0) reasons.push(`refresh #${refreshSeed}`);
    return {
      article: a,
      score: a.popularity || 0,
      components: { slotPopularity: a.popularity || 0 },
      reasons,
      signal,
      slot: signal,
    };
  };

  const selectors = {
    popular: () => pick(() => true, "popular"),
    theme: () => pick((a) => (prefs.topics || []).includes(a.theme), "theme"),
    place: () => pick((a) => (prefs.places || []).includes(a.place), "place"),
    publisher: () => pick((a) => (prefs.publishers || []).includes(a.publisher), "publisher"),
    surprise: () =>
      pick(
        (a) => !(prefs.topics || []).includes(a.theme) && (a.popularity || 0) < 0.7,
        "surprise"
      ),
  };

  let guard = 0;
  while (feedRows.length < limit && guard < limit * 10) {
    const signal = slotOrder[feedRows.length % slotOrder.length];
    let row = selectors[signal]?.() || selectors.popular();
    if (!row) row = selectors.popular();
    if (!row) break;
    feedRows.push(row);
    slotLog.push({
      rank: feedRows.length,
      signal,
      articleId: row.article.id,
      title: row.article.title,
    });
    guard += 1;
  }

  const v4 = v4Rerank(feedRows, { topK: limit, ...v4Config });
  const byId = Object.fromEntries(feedRows.map((r) => [r.article.id, r]));
  v4.items = v4.items.map((it) => {
    const prev = byId[it.id];
    return prev
      ? { ...it, slot: prev.slot, signal: prev.signal, reasons: prev.reasons }
      : it;
  });

  return {
    path: "cold",
    pathLabel: "Cold start → survey slot feed → v4",
    items: v4.items,
    pipeline: {
      path: "cold",
      historyLen: 0,
      coldThreshold: SURVEY_RULE.coldThreshold,
      slotOrder,
      slotFillLog: slotLog,
      surveyNote: SURVEY_RULE.note,
      v4Steps: v4.steps,
      v4Config: v4.config,
      stages: v4.stages,
      capDecisions: v4.capDecisions,
      prefs,
      honesty: "Cold path uses the real survey production rule. Catalog is demo content.",
    },
  };
}

function buildWarmFeed(user, limit = 12, v4Config = {}, excludeIds = [], options = {}) {
  const prefs = user.prefs || {};
  const history = user.history || [];
  const historySet = new Set([...(history || []), ...(excludeIds || [])]);
  const articles = getArticles();
  const refreshSeed = Number(options.refreshSeed) || 0;
  const deprioritize = new Set(options.deprioritizeIds || []);

  let scored = articles
    .filter((a) => !historySet.has(a.id))
    .map((a) => {
      const s = scoreArticle(a, prefs, history);
      let score = s.score;
      // On refresh, demote last page of stories and add a small rotate bias
      if (deprioritize.has(a.id)) score *= 0.55;
      // stable-ish variety bias from seed (changes order without pure randomness)
      const salt = ((a.id.charCodeAt(1) || 0) * 17 + refreshSeed * 31) % 100;
      score = score + salt * 0.002;
      const reasons = s.reasons.slice();
      if (refreshSeed > 0) reasons.push(`refresh #${refreshSeed}`);
      return {
        article: a,
        score,
        components: s.components,
        reasons,
        signal: "warm_v3_proxy",
      };
    })
    .sort((a, b) => b.score - a.score);

  // Rotate candidate window so each refresh surfaces different stories
  if (scored.length > limit) {
    const start = (refreshSeed * Math.max(2, Math.floor(limit / 2))) % scored.length;
    scored = scored.slice(start).concat(scored.slice(0, start));
  }
  scored = scored.slice(0, Math.max(limit * 3, 24));

  const v4 = v4Rerank(scored, { topK: limit, ...v4Config });

  return {
    path: "warm",
    pathLabel: "Warm → preference scores (v3 proxy) → v4 re-rank",
    v3Mode: "proxy",
    items: v4.items,
    pipeline: {
      path: "warm",
      v3Mode: "proxy",
      historyLen: user.historyLen ?? history.length,
      user: { id: user.id, name: user.name },
      prefs,
      candidatePoolSize: scored.length,
      v4Steps: v4.steps,
      v4Config: v4.config,
      stages: v4.stages,
      capDecisions: v4.capDecisions,
      topRawScores: scored.slice(0, 12).map((r) => ({
        articleId: r.article.id,
        title: r.article.title,
        score: +r.score.toFixed(4),
        components: r.components,
      })),
      honesty:
        "v3Mode=proxy: warm scores are preference stand-ins (not the trained .pt). " +
        "Load phone_demo/v3_bundle.js (export_demo_bundle.py) or ?v3api= for real TwoTowerV3. " +
        "v4 re-rank matches the thesis algorithm.",
    },
  };
}

function buildSessionFeed(
  prefs,
  interactions,
  limit = 12,
  v4Config = {},
  excludeIds = [],
  options = {}
) {
  // Track positive engagement per article (opened/saved wins unless later unsaved-only)
  const status = new Map(); // id -> { opened, saved }
  for (const x of interactions || []) {
    const cur = status.get(x.articleId) || { opened: false, saved: false };
    if (x.action === "opened" || x.action === "open") cur.opened = true;
    if (x.action === "saved" || x.action === "save") cur.saved = true;
    if (x.action === "unsaved" || x.action === "unsave") cur.saved = false;
    status.set(x.articleId, cur);
  }

  const positive = [];
  for (const [id, st] of status.entries()) {
    if (st.opened || st.saved) positive.push(id);
  }

  const livePrefs = {
    topics: [...(prefs.topics || [])],
    places: [...(prefs.places || [])],
    publishers: [...(prefs.publishers || [])],
    balance: prefs.balance || "half",
    name: prefs.name || "You",
  };

  for (const id of positive) {
    const a = articleById(id);
    if (!a) continue;
    if (!livePrefs.topics.includes(a.theme) && livePrefs.topics.length < 6) {
      livePrefs.topics.push(a.theme);
    }
    if (!livePrefs.places.includes(a.place) && livePrefs.places.length < 4) {
      livePrefs.places.push(a.place);
    }
  }

  const exclude = excludeIds || [];

  if (positive.length < SURVEY_RULE.coldThreshold) {
    const cold = buildColdFeed(livePrefs, limit, v4Config, exclude, options);
    cold.pipeline.historyLen = positive.length;
    cold.pipeline.note = `Still cold: ${positive.length} < ${SURVEY_RULE.coldThreshold} positives`;
    if (options.refreshSeed) cold.pipeline.refreshSeed = options.refreshSeed;
    return cold;
  }

  const warm = buildWarmFeed(
    {
      id: "session_user",
      name: livePrefs.name,
      historyLen: positive.length,
      prefs: livePrefs,
      history: positive,
    },
    limit,
    v4Config,
    exclude,
    options
  );
  if (options.refreshSeed) warm.pipeline.refreshSeed = options.refreshSeed;
  return warm;
}


  window.COLUMN_ENGINE = {
    buildColdFeed: buildColdFeed,
    buildWarmFeed: buildWarmFeed,
    buildSessionFeed: buildSessionFeed,
    /** True when real v3 bundle or API client is available */
    v3Status: function () {
      if (window.COLUMN_V3 && window.COLUMN_V3.statusText) {
        return window.COLUMN_V3.statusText();
      }
      return "v3 proxy (offline stand-in)";
    },
  };
})();
