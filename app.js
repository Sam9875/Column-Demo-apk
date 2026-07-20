/* Column phone demo — robust click handling */
(function () {
  "use strict";

  function boot() {
    try {
      if (!window.COLUMN_CATALOG) throw new Error("data.js failed to load");
      if (!window.COLUMN_ENGINE) throw new Error("engine.js failed to load");
      App.init();
    } catch (err) {
      console.error(err);
      var app = document.getElementById("app");
      if (app) {
        app.innerHTML =
          '<div style="padding:20px;font-family:sans-serif">' +
          "<h3>App failed to start</h3><pre style='white-space:pre-wrap;color:#b91c1c'>" +
          String(err && err.message ? err.message : err) +
          "</pre><p>Hard-refresh the page (Ctrl+F5).</p></div>";
      }
    }
  }

  var App = {
    state: {
      screen: "welcome",
      mode: null,
      prefs: { name: "", topics: [], places: [], publishers: [], balance: "half" },
      demoUser: null,
      interactions: [],
      flags: {},
      feed: null,
      articleId: null,
      refreshSeed: 0,
      lastFeedIds: [],
      v4: {
        lambdaMmr: 0.7,
        freshnessWeight: 0.15,
        maxPerPublisher: 2,
        maxPerTheme: 3,
        enableFreshness: true,
        enableMmr: true,
        enableCaps: true,
      },
    },

    init: function () {
      var self = this;
      this.bindClicks();
      this.setClock();
      setInterval(function () {
        self.setClock();
      }, 30000);
      this.show("welcome");
      this.updateV3StatusCard();
      // Probe optional real-v3 API (?v3api=http://host:port)
      if (window.COLUMN_V3 && window.COLUMN_V3.probeApi) {
        window.COLUMN_V3.probeApi().then(function () {
          console.log("[Column demo] v3:", window.COLUMN_V3.statusText());
          self.updateV3StatusCard();
        });
      }
      console.log(
        "[Column demo] ready ·",
        window.COLUMN_V3 ? window.COLUMN_V3.statusText() : "v3 proxy",
        "bundleUsers=",
        window.COLUMN_V3 && window.COLUMN_V3.bundleUsers
          ? window.COLUMN_V3.bundleUsers().length
          : 0
      );
    },

    updateV3StatusCard: function () {
      var text = this.$("#v3-status-text");
      var btn = this.$("#v3-open-demos");
      var card = this.$("#v3-status-card");
      if (!text) return;
      var has =
        window.COLUMN_V3 &&
        window.COLUMN_V3.hasRealV3Users &&
        window.COLUMN_V3.hasRealV3Users();
      var status = window.COLUMN_V3 ? window.COLUMN_V3.statusText() : "v3 proxy (offline stand-in)";
      if (has) {
        text.innerHTML =
          "<b>Real v3 loaded.</b> " +
          this.esc(status) +
          "<br/>Tap below → open a green <b>v3 real</b> reader (Giulia / Marco / Sofia).";
        if (btn) btn.style.display = "block";
        if (card) {
          card.style.borderColor = "#16a34a";
          card.style.background = "#f0fdf4";
        }
      } else {
        text.innerHTML =
          "<b>v3 proxy mode.</b> " +
          this.esc(status) +
          "<br/>If you exported a bundle, hard-refresh (Ctrl+F5) and open this folder via " +
          "<code>http://127.0.0.1:8790/</code> (not GitHub / not double-click).";
        if (btn) btn.style.display = "none";
        if (card) {
          card.style.borderColor = "#ca8a04";
          card.style.background = "#fffbeb";
        }
      }
    },

    cat: function () {
      return window.COLUMN_CATALOG;
    },
    eng: function () {
      return window.COLUMN_ENGINE;
    },

    /** Resolve article from catalog, current feed, or real-v3 bundle */
    resolveArticle: function (id) {
      var a = this.cat().articleById(id);
      if (a) return this.normalizeArticle(a);
      var feed = this.state.feed;
      if (feed && feed.items) {
        for (var i = 0; i < feed.items.length; i++) {
          if (feed.items[i].id === id) return this.normalizeArticle(feed.items[i]);
        }
      }
      if (window.COLUMN_V3 && window.COLUMN_V3.getBundle) {
        var b = window.COLUMN_V3.getBundle();
        if (b && b.articles) {
          for (var j = 0; j < b.articles.length; j++) {
            if (b.articles[j].id === id) return this.normalizeArticle(b.articles[j]);
          }
        }
      }
      return null;
    },

    normalizeArticle: function (a) {
      if (!a) return null;
      var o = Object.assign({}, a);
      if (o.hoursAgo == null && o.hours_ago != null) o.hoursAgo = o.hours_ago;
      if (o.hoursAgo == null) o.hoursAgo = 12;
      if (!o.gradientFrom) o.gradientFrom = o.cover_from || o.gradient_from || "#1e293b";
      if (!o.gradientTo) o.gradientTo = o.cover_to || o.gradient_to || "#1d4ed8";
      if (!o.summary && o.dek) o.summary = o.dek;
      if (!o.author) o.author = "Column";
      if (!o.body) {
        o.body = o.summary || "";
      }
      if (Array.isArray(o.body)) o.body = o.body.join("\n\n");
      return o;
    },

    $: function (sel, root) {
      return (root || document).querySelector(sel);
    },
    $$: function (sel, root) {
      return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    },

    toast: function (msg) {
      var el = this.$("#toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(this._toastT);
      var self = this;
      this._toastT = setTimeout(function () {
        el.classList.remove("show");
      }, 1600);
    },

    esc: function (s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    },

    skipped: function () {
      var out = [];
      var flags = this.state.flags;
      for (var id in flags) {
        if (flags[id] && flags[id].skip) out.push(id);
      }
      return out;
    },

    positiveCount: function () {
      var n = 0;
      var flags = this.state.flags;
      for (var id in flags) {
        if (flags[id] && (flags[id].opened || flags[id].saved)) n += 1;
      }
      return n;
    },

    rebuildFeed: function (opts) {
      opts = opts || {};
      var st = this.state;
      var self = this;
      var exclude = this.skipped();
      var options = {
        refreshSeed: st.refreshSeed || 0,
        deprioritizeIds: st.lastFeedIds || [],
      };

      function applyResult(result) {
        st.feed = result;
        if (result && result.items) {
          st.lastFeedIds = result.items.map(function (a) {
            return a.id;
          });
        }
        if (opts.rerender && st.screen === "feed") self.renderFeed();
        if (opts.rerender && st.screen === "debug") self.renderDebug();
        return result;
      }

      // Warm demo: prefer real v3 (bundle precompute or live API)
      if (st.mode === "warm_demo" && st.demoUser) {
        if (window.COLUMN_V3 && window.COLUMN_V3.buildWarmFeedAsync) {
          return window.COLUMN_V3
            .buildWarmFeedAsync(st.demoUser, 12, st.v4, exclude, options, self.eng())
            .then(applyResult);
        }
        return Promise.resolve(
          applyResult(this.eng().buildWarmFeed(st.demoUser, 12, st.v4, exclude, options))
        );
      }

      if (st.mode === "session") {
        var result = this.eng().buildSessionFeed(
          st.prefs,
          st.interactions,
          12,
          st.v4,
          exclude,
          options
        );
        return Promise.resolve(applyResult(result));
      }
      return Promise.resolve(applyResult(null));
    },

    show: function (screen) {
      this.state.screen = screen;
      this.$$(".screen").forEach(function (el) {
        if (el.getAttribute("data-screen") === screen) {
          el.classList.add("active");
          el.style.display = "block";
          el.setAttribute("aria-hidden", "false");
        } else {
          el.classList.remove("active");
          el.style.display = "none";
          el.setAttribute("aria-hidden", "true");
        }
      });

      var topbar = this.$("#app-topbar");
      var toolbar = this.$("#app-toolbar");
      if (topbar) topbar.style.display = screen === "welcome" ? "none" : "flex";
      if (toolbar) toolbar.style.display = screen === "feed" ? "flex" : "none";

      this.renderTopbar();
      if (screen === "onboard") this.renderOnboard();
      if (screen === "demos") this.renderDemos();
      if (screen === "feed") this.renderFeed();
      if (screen === "article") this.renderArticle();
      if (screen === "explain") this.renderExplain();
      if (screen === "debug") this.renderDebug();

      // scroll active screen to top
      var active = this.$('.screen[data-screen="' + screen + '"]');
      if (active) active.scrollTop = 0;
    },

    renderTopbar: function () {
      var path = this.state.feed && this.state.feed.path;
      var v3m =
        (this.state.feed && (this.state.feed.v3Mode || (this.state.feed.pipeline && this.state.feed.pipeline.v3Mode))) ||
        "";
      var pill = this.$("#path-pill");
      var sub = this.$("#top-sub");
      if (pill) {
        if (!path) {
          pill.style.display = "none";
        } else {
          pill.style.display = "inline-flex";
          var label = path;
          if (path === "warm" && v3m === "real") label = "warm · v3 real";
          else if (path === "warm" && v3m === "proxy") label = "warm · v3 proxy";
          pill.textContent = label;
          pill.className = "pill " + path;
        }
      }
      if (sub) {
        var v3status =
          window.COLUMN_V3 && window.COLUMN_V3.statusText
            ? " · " + window.COLUMN_V3.statusText()
            : "";
        sub.textContent = this.state.prefs.name
          ? this.state.prefs.name + " · press review"
          : "Column prototype" + (path ? "" : v3status);
      }
    },

    syncNameFromInput: function () {
      var name = this.$("#pref-name");
      if (name) {
        this.state.prefs.name = String(name.value || "").trim();
      }
      return this.state.prefs.name;
    },

    renderOnboard: function () {
      // Keep whatever the user already typed — do not wipe name on chip/balance re-render
      this.syncNameFromInput();
      var C = this.cat();
      var prefs = this.state.prefs;
      var groups = {
        topics: C.TOPICS,
        places: C.PLACES,
        publishers: C.PUBLISHERS,
      };
      var self = this;
      Object.keys(groups).forEach(function (group) {
        var host = self.$("#chips-" + group);
        if (!host) return;
        var max = group === "topics" ? 4 : 3;
        host.innerHTML = groups[group]
          .map(function (v) {
            var on = prefs[group].indexOf(v) >= 0 ? " on" : "";
            return (
              '<button type="button" class="chip' +
              on +
              '" data-action="chip" data-group="' +
              self.esc(group) +
              '" data-value="' +
              self.esc(v) +
              '" data-max="' +
              max +
              '">' +
              self.esc(v) +
              "</button>"
            );
          })
          .join("");
      });
      this.$$("[data-action='balance']").forEach(function (el) {
        el.classList.toggle("on", el.getAttribute("data-value") === prefs.balance);
      });
      var name = this.$("#pref-name");
      if (name) {
        // Always restore from state (synced above); never blank unless truly empty
        name.value = prefs.name || "";
      }
    },

    demoUsers: function () {
      var base = this.cat().DEMO_USERS || [];
      if (window.COLUMN_V3 && window.COLUMN_V3.getDemoUsersMerged) {
        return window.COLUMN_V3.getDemoUsersMerged(base);
      }
      return base;
    },

    renderDemos: function () {
      var host = this.$("#demo-list");
      if (!host) return;
      var self = this;
      var users = this.demoUsers();
      var v3note =
        window.COLUMN_V3 && window.COLUMN_V3.hasRealV3Users && window.COLUMN_V3.hasRealV3Users()
          ? '<div class="card" style="border-color:#16a34a"><div class="section-label">Real v3 loaded</div>' +
            '<p class="p" style="margin:0">' +
            self.esc(window.COLUMN_V3.statusText()) +
            " — open a <b>v3_real_*</b> user below.</p></div>"
          : '<div class="card"><div class="section-label">v3 mode</div>' +
            '<p class="p" style="margin:0">' +
            self.esc(window.COLUMN_V3 ? window.COLUMN_V3.statusText() : "v3 proxy") +
            ". To use the trained model, run <code>v3_pipeline/export_demo_bundle.py</code> " +
            "after downloading <code>column_v3_real_best.pt</code>.</p></div>";
      host.innerHTML =
        v3note +
        users
          .map(function (u) {
            var isReal = u.v3Mode === "real" || String(u.id).indexOf("v3_real") === 0;
            return (
              '<div class="card"' +
              (isReal ? ' style="border-color:#16a34a"' : "") +
              ">" +
              '<strong style="font-size:16px">' +
              self.esc(u.name) +
              "</strong>" +
              (isReal
                ? '<span class="pill warm" style="margin-left:8px">v3 real</span>'
                : '<span class="pill" style="margin-left:8px;opacity:.7">v3 proxy</span>') +
              '<div style="color:var(--blue);font-weight:700;font-size:13px;margin-top:2px">' +
              self.esc(u.subtitle) +
              "</div>" +
              '<div style="font-size:12px;color:var(--muted);margin-top:6px">History · ' +
              u.historyLen +
              "</div>" +
              '<div style="font-size:12px;color:var(--muted)">' +
              self.esc((u.prefs.topics || []).join(", ")) +
              "</div>" +
              '<button type="button" class="btn primary" data-action="warm" data-id="' +
              self.esc(u.id) +
              '" style="margin-top:10px">Open their feed</button>' +
              "</div>"
            );
          })
          .join("");
    },

    renderFeed: function () {
      var host = this.$("#feed-list");
      var meta = this.$("#feed-meta");
      if (!host) return;
      var feed = this.state.feed;
      if (!feed) {
        host.innerHTML =
          '<div class="card"><p class="p">No feed yet.</p>' +
          '<button type="button" class="btn primary" data-action="nav" data-screen="welcome">Go home</button></div>';
        if (meta) meta.textContent = "";
        return;
      }
      var flags = this.state.flags;
      var self = this;
      var items = (feed.items || [])
        .map(function (a) {
          return self.normalizeArticle(a);
        })
        .filter(function (a) {
          return a && !(flags[a.id] && flags[a.id].skip);
        });
      if (meta) {
        var v3tag =
          feed.v3Mode === "real" || (feed.pipeline && feed.pipeline.v3Mode === "real")
            ? " · v3 real"
            : feed.path === "warm"
              ? " · v3 proxy"
              : "";
        meta.textContent =
          items.length +
          " stories · " +
          this.positiveCount() +
          " positives · " +
          (feed.pathLabel || "") +
          v3tag;
      }
      if (!items.length) {
        host.innerHTML =
          '<div class="card"><p class="p">All cards skipped.</p>' +
          '<button type="button" class="btn primary" data-action="refresh">Refresh feed</button></div>';
        return;
      }
      host.innerHTML = items
        .map(function (a) {
          var fl = flags[a.id] || {};
          var pct = Math.round(((a.v4Relevance != null ? a.v4Relevance : a.score) || 0) * 100);
          var sig = String(a.signal || a.slot || "rec").replace(/_/g, " ");
          var cls = "article story-card";
          if (fl.opened) cls += " opened";
          if (fl.saved) cls += " saved";
          var from = a.gradientFrom || "#1e293b";
          var to = a.gradientTo || "#1d4ed8";
          var author = a.author || "Staff";
          var timeLabel =
            a.hoursAgo < 1 ? "Just now" : a.hoursAgo + "h ago";
          return (
            '<article class="' +
            cls +
            '">' +
            '<button type="button" class="story-cover story-open" data-action="open" data-id="' +
            self.esc(a.id) +
            '" style="background:linear-gradient(135deg,' +
            from +
            "," +
            to +
            ')" aria-label="Open article">' +
            '<div class="story-cover-top"><span class="sig">' +
            self.esc(sig) +
            '</span><span class="rank">#' +
            a.rank +
            "</span></div>" +
            '<div class="story-cover-bottom"><span class="story-theme">' +
            self.esc(a.theme) +
            '</span><span class="open-hint">Tap to open →</span></div>' +
            "</button>" +
            '<div class="story-body">' +
            '<div class="story-byline">' +
            '<span class="pub">' +
            self.esc(a.publisher) +
            "</span>" +
            '<span class="dot">·</span>' +
            '<span class="time">' +
            self.esc(timeLabel) +
            "</span>" +
            '<span class="dot">·</span>' +
            '<span class="place">' +
            self.esc(a.place) +
            "</span></div>" +
            '<button type="button" class="story-title-btn" data-action="open" data-id="' +
            self.esc(a.id) +
            '"><h4>' +
            self.esc(a.title) +
            "</h4></button>" +
            '<p class="sum">' +
            self.esc(a.summary || "") +
            "</p>" +
            '<div class="story-author">By ' +
            self.esc(author) +
            "</div>" +
            '<div class="bar" title="Match score"><i style="width:' +
            Math.max(8, Math.min(100, pct)) +
            '%"></i></div>' +
            '<div class="why"><b>Why for you ·</b> ' +
            self.esc((a.reasons || []).join(" · ")) +
            "</div>" +
            '<div class="actions actions-main">' +
            '<button type="button" class="btn primary open-article-btn" data-action="open" data-id="' +
            self.esc(a.id) +
            '">Open article</button>' +
            "</div>" +
            '<div class="actions">' +
            '<button type="button" class="btn sm" data-action="save" data-id="' +
            self.esc(a.id) +
            '">' +
            (fl.saved ? "Saved ✓" : "Save") +
            "</button>" +
            '<button type="button" class="btn sm" data-action="skip" data-id="' +
            self.esc(a.id) +
            '">Skip</button>' +
            '<button type="button" class="btn sm" data-action="explain" data-id="' +
            self.esc(a.id) +
            '">Why?</button>' +
            "</div></div></article>"
          );
        })
        .join("");
    },

    renderArticle: function () {
      var host = this.$("#article-body");
      if (!host) return;
      var id = this.state.articleId;
      var a = this.resolveArticle(id);
      if (!a) {
        host.innerHTML =
          '<div class="card"><p class="p">Article not found</p>' +
          '<button type="button" class="btn" data-action="nav" data-screen="feed">Back</button></div>';
        return;
      }
      var fl = this.state.flags[a.id] || {};
      var self = this;
      var from = a.gradientFrom || "#1e293b";
      var to = a.gradientTo || "#1d4ed8";
      var paras = String(a.body || "")
        .split(/\n\n+/)
        .filter(Boolean)
        .map(function (p) {
          return '<p class="body-p">' + self.esc(p.trim()) + "</p>";
        })
        .join("");
      host.innerHTML =
        '<div class="reader-cover" style="background:linear-gradient(145deg,' +
        from +
        "," +
        to +
        ')"><span class="reader-theme">' +
        self.esc(a.theme) +
        "</span></div>" +
        '<div class="kicker">' +
        self.esc(a.publisher) +
        " · " +
        self.esc(a.place) +
        " · " +
        self.esc(a.hoursAgo) +
        "h ago</div>" +
        '<h2 class="article-title">' +
        self.esc(a.title) +
        "</h2>" +
        '<div class="reader-byline">By <b>' +
        self.esc(a.author || "Staff") +
        "</b></div>" +
        '<p class="deck">' +
        self.esc(a.summary || "") +
        "</p>" +
        '<div class="reader-body">' +
        paras +
        "</div>" +
        (a.reasons && a.reasons.length
          ? '<div class="why-box"><b>Why ranked for you</b><br/>' +
            self.esc(a.reasons.join(" · ")) +
            "</div>"
          : "") +
        '<button type="button" class="btn primary" data-action="save" data-id="' +
        self.esc(a.id) +
        '">' +
        (fl.saved ? "Saved ✓ (tap to unsave)" : "Save article") +
        "</button>" +
        '<button type="button" class="btn" data-action="skip" data-id="' +
        self.esc(a.id) +
        '">Not for me</button>' +
        '<button type="button" class="btn" data-action="explain" data-id="' +
        self.esc(a.id) +
        '">Why this ranking?</button>' +
        '<button type="button" class="btn ghost" data-action="nav" data-screen="feed">Back to feed</button>';
    },

    renderExplain: function () {
      var host = this.$("#explain-body");
      if (!host) return;
      var id = this.state.articleId;
      var stages = (this.state.feed && this.state.feed.pipeline && this.state.feed.pipeline.stages) || {};
      var inFeed =
        this.state.feed &&
        this.state.feed.items &&
        this.state.feed.items.filter(function (x) {
          return x.id === id;
        })[0];
      function pick(arr) {
        return (arr || []).filter(function (x) {
          return x.articleId === id;
        });
      }
      var mentions = {
        scored: pick(stages.scoredInput),
        freshness: pick(stages.afterFreshness),
        mmr: pick(stages.afterMmr),
        final: pick(stages.final),
      };
      var self = this;
      host.innerHTML =
        '<div class="card"><div class="section-label">In feed</div><div class="mono">' +
        self.esc(
          inFeed
            ? JSON.stringify(
                {
                  rank: inFeed.rank,
                  score: inFeed.score,
                  v4Relevance: inFeed.v4Relevance,
                  signal: inFeed.signal,
                  reasons: inFeed.reasons,
                },
                null,
                2
              )
            : "Not in top feed"
        ) +
        '</div></div><div class="card"><div class="section-label">Pipeline stages</div><div class="mono">' +
        self.esc(JSON.stringify(mentions, null, 2)) +
        '</div></div><button type="button" class="btn primary" data-action="nav" data-screen="feed">Back to feed</button>' +
        '<button type="button" class="btn" data-action="open" data-id="' +
        self.esc(id) +
        '">Open article</button>';
    },

    renderDebug: function () {
      var host = this.$("#debug-body");
      if (!host) return;
      var f = this.state.feed;
      if (!f) {
        host.innerHTML =
          '<div class="card"><p class="p">Generate a feed first.</p>' +
          '<button type="button" class="btn primary" data-action="nav" data-screen="welcome">Home</button></div>';
        return;
      }
      var p = f.pipeline || {};
      var v4 = this.state.v4;
      var self = this;
      var slotLog = (p.slotFillLog || [])
        .map(function (s) {
          return s.rank + " [" + s.signal + "] " + s.articleId + " " + s.title;
        })
        .join("\n");
      var final = ((p.stages && p.stages.final) || [])
        .map(function (s) {
          return "#" + s.rank + " " + s.articleId + " " + s.score;
        })
        .join("\n");
      host.innerHTML =
        '<div class="card"><div class="section-label">Session</div>' +
        '<p class="p"><b>Path:</b> ' +
        self.esc(f.path) +
        "</p>" +
        '<p class="p"><b>v3 mode:</b> ' +
        self.esc(f.v3Mode || p.v3Mode || (f.path === "warm" ? "proxy" : "n/a (cold)")) +
        " · " +
        self.esc(window.COLUMN_V3 ? window.COLUMN_V3.statusText() : "v3 proxy") +
        "</p>" +
        (p.checkpoint_val_auc != null
          ? '<p class="p"><b>Checkpoint val AUC:</b> ' +
            Number(p.checkpoint_val_auc).toFixed(4) +
            "</p>"
          : "") +
        '<p class="p"><b>Positives:</b> ' +
        self.positiveCount() +
        "</p>" +
        '<p class="p">' +
        self.esc(p.surveyNote || p.honesty || "") +
        "</p></div>" +
        '<div class="card"><div class="section-label">v4 knobs</div>' +
        '<label class="p">λ MMR</label><input class="field" id="dbg-lambda" type="number" step="0.05" min="0" max="1" value="' +
        v4.lambdaMmr +
        '"/>' +
        '<label class="p" style="display:block;margin-top:8px">Freshness</label><input class="field" id="dbg-fresh" type="number" step="0.05" min="0" max="1" value="' +
        v4.freshnessWeight +
        '"/>' +
        '<label class="p" style="display:flex;gap:8px;margin-top:10px;align-items:center"><input type="checkbox" id="dbg-ef"' +
        (v4.enableFreshness ? " checked" : "") +
        "/> Freshness on</label>" +
        '<label class="p" style="display:flex;gap:8px;margin-top:6px;align-items:center"><input type="checkbox" id="dbg-em"' +
        (v4.enableMmr ? " checked" : "") +
        "/> MMR on</label>" +
        '<label class="p" style="display:flex;gap:8px;margin-top:6px;align-items:center"><input type="checkbox" id="dbg-ec"' +
        (v4.enableCaps ? " checked" : "") +
        "/> Caps on</label>" +
        '<button type="button" class="btn primary" data-action="rerank">Re-rank feed</button></div>' +
        (slotLog
          ? '<div class="card"><div class="section-label">Cold slot log</div><div class="mono">' +
            self.esc(slotLog) +
            "</div></div>"
          : "") +
        '<div class="card"><div class="section-label">Final ranking</div><div class="mono">' +
        self.esc(final) +
        "</div></div>" +
        '<button type="button" class="btn primary" data-action="nav" data-screen="feed">Back to feed</button>';
    },

    startSession: function () {
      var self = this;
      this.syncNameFromInput();
      if (!this.state.prefs.topics.length) {
        this.toast("Pick at least 1 topic");
        return;
      }
      this.state.prefs.name = this.state.prefs.name || "Reader";
      this.state.mode = "session";
      this.state.demoUser = null;
      this.state.interactions = [];
      this.state.flags = {};
      this.rebuildFeed({ rerender: false }).then(function () {
        self.show("feed");
        self.toast("Cold feed ready");
      });
    },

    startWarm: function (id) {
      var self = this;
      var users = this.demoUsers();
      var user = null;
      for (var i = 0; i < users.length; i++) {
        if (users[i].id === id) user = users[i];
      }
      if (!user) {
        this.toast("User not found");
        return;
      }
      this.state.mode = "warm_demo";
      this.state.demoUser = user;
      this.state.prefs = {
        name: user.name,
        topics: (user.prefs && user.prefs.topics ? user.prefs.topics : []).slice(),
        places: (user.prefs && user.prefs.places ? user.prefs.places : []).slice(),
        publishers: (user.prefs && user.prefs.publishers ? user.prefs.publishers : []).slice(),
        balance: (user.prefs && user.prefs.balance) || "half",
      };
      this.state.interactions = (user.history || []).map(function (aid) {
        return { articleId: aid, action: "opened", ts: Date.now() };
      });
      this.state.flags = {};
      this.rebuildFeed({ rerender: false }).then(function () {
        self.show("feed");
        var mode =
          self.state.feed && self.state.feed.v3Mode === "real"
            ? " · real v3"
            : " · v3 proxy";
        self.toast(user.name + "'s feed ready" + mode);
      });
    },

    interact: function (id, action) {
      if (!this.state.mode) {
        this.toast("Start a session first");
        return;
      }
      var prev = this.state.flags[id] || {};
      var fl = {
        opened: !!prev.opened,
        saved: !!prev.saved,
        skip: !!prev.skip,
      };
      var before = this.state.feed && this.state.feed.path;
      var msg = "";

      var self = this;
      if (action === "open") {
        fl.opened = true;
        this.state.interactions.push({ articleId: id, action: "opened", ts: Date.now() });
        this.state.flags[id] = fl;
        this.state.articleId = id;
        this.rebuildFeed({ rerender: false }).then(function () {
          self.show("article");
          if (before === "cold" && self.state.feed && self.state.feed.path === "warm") {
            self.toast("Promoted to warm path");
          } else {
            self.toast("Opened");
          }
        });
        return;
      }

      if (action === "save") {
        fl.saved = !prev.saved;
        fl.opened = true;
        this.state.interactions.push({
          articleId: id,
          action: fl.saved ? "saved" : "unsaved",
          ts: Date.now(),
        });
        msg = fl.saved ? "Saved ✓" : "Unsaved";
      } else if (action === "skip") {
        fl.skip = true;
        this.state.interactions.push({ articleId: id, action: "skip", ts: Date.now() });
        msg = "Hidden from feed";
      } else if (action === "explain") {
        this.state.articleId = id;
        this.show("explain");
        return;
      }

      this.state.flags[id] = fl;
      this.rebuildFeed({ rerender: false }).then(function () {
        if (action === "skip" && self.state.screen === "article") {
          self.show("feed");
        } else if (self.state.screen === "feed") {
          self.renderFeed();
          self.renderTopbar();
        } else if (self.state.screen === "article") {
          self.renderArticle();
          self.renderTopbar();
        } else {
          self.show(self.state.screen);
        }
        if (before === "cold" && self.state.feed && self.state.feed.path === "warm") {
          self.toast("Promoted to warm path");
        } else if (msg) {
          self.toast(msg);
        }
      });
    },

    reset: function () {
      this.state.mode = null;
      this.state.demoUser = null;
      this.state.prefs = { name: "", topics: [], places: [], publishers: [], balance: "half" };
      this.state.interactions = [];
      this.state.flags = {};
      this.state.feed = null;
      this.state.articleId = null;
      this.state.refreshSeed = 0;
      this.state.lastFeedIds = [];
      this.show("welcome");
      this.toast("Session cleared");
    },

    handleAction: function (el) {
      var action = el.getAttribute("data-action");
      if (!action) return false;

      if (action === "nav") {
        var screen = el.getAttribute("data-screen");
        // Fresh form only when starting onboarding from welcome with empty session
        if (screen === "onboard" && this.state.screen === "welcome" && !this.state.mode) {
          this.state.prefs = {
            name: this.state.prefs.name || "",
            topics: [],
            places: [],
            publishers: [],
            balance: "half",
          };
        }
        // Leaving onboard: keep name
        if (this.state.screen === "onboard") this.syncNameFromInput();
        if ((screen === "feed" || screen === "debug") && !this.state.feed) {
          this.toast("Start a session first");
          return true;
        }
        this.show(screen);
        return true;
      }
      if (action === "reset" || action === "logo") {
        this.reset();
        return true;
      }
      if (action === "build") {
        this.syncNameFromInput();
        this.startSession();
        return true;
      }
      if (action === "warm") {
        this.startWarm(el.getAttribute("data-id"));
        return true;
      }
      if (action === "chip") {
        this.syncNameFromInput();
        var group = el.getAttribute("data-group");
        var value = el.getAttribute("data-value");
        var max = Number(el.getAttribute("data-max") || 3);
        var arr = this.state.prefs[group];
        var idx = arr.indexOf(value);
        if (idx >= 0) arr.splice(idx, 1);
        else if (arr.length < max) arr.push(value);
        else {
          this.toast("Pick up to " + max);
          return true;
        }
        this.renderOnboard();
        return true;
      }
      if (action === "balance") {
        this.syncNameFromInput();
        this.state.prefs.balance = el.getAttribute("data-value");
        this.renderOnboard();
        return true;
      }
      if (action === "open" || action === "save" || action === "skip" || action === "explain") {
        this.interact(el.getAttribute("data-id"), action);
        return true;
      }
      if (action === "refresh") {
        // Pull-to-refresh style: rotate catalog + deprioritize last page
        // so the news list visibly changes.
        var selfRefresh = this;
        this.state.articleId = null;
        this.state.refreshSeed = (this.state.refreshSeed || 0) + 1;
        var prevIds = (this.state.lastFeedIds || []).slice();
        this.rebuildFeed({ isRefresh: true, rerender: true }).then(function (result) {
          selfRefresh.show("feed");
          var n = result && result.items ? result.items.length : 0;
          var newIds =
            result && result.items
              ? result.items.map(function (a) {
                  return a.id;
                })
              : [];
          var changed = 0;
          for (var i = 0; i < newIds.length; i++) {
            if (prevIds.indexOf(newIds[i]) < 0) changed += 1;
          }
          selfRefresh.toast(
            "New mix · " +
              changed +
              " different stories · refresh #" +
              selfRefresh.state.refreshSeed
          );
          var feedScreen = selfRefresh.$('[data-screen="feed"]');
          if (feedScreen) feedScreen.scrollTop = 0;
          var list = selfRefresh.$("#feed-list");
          if (list) {
            list.style.opacity = "0.25";
            setTimeout(function () {
              list.style.opacity = "1";
            }, 150);
          }
          var meta = selfRefresh.$("#feed-meta");
          if (meta && result) {
            meta.textContent =
              n +
              " stories · refresh #" +
              selfRefresh.state.refreshSeed +
              " · " +
              (result.pathLabel || "") +
              " · " +
              changed +
              " new vs last page";
          }
        });
        return true;
      }
      if (action === "rerank") {
        var selfRerank = this;
        var lambda = this.$("#dbg-lambda");
        var fresh = this.$("#dbg-fresh");
        var ef = this.$("#dbg-ef");
        var em = this.$("#dbg-em");
        var ec = this.$("#dbg-ec");
        if (lambda) this.state.v4.lambdaMmr = Number(lambda.value) || 0.7;
        if (fresh) this.state.v4.freshnessWeight = Number(fresh.value) || 0.15;
        if (ef) this.state.v4.enableFreshness = !!ef.checked;
        if (em) this.state.v4.enableMmr = !!em.checked;
        if (ec) this.state.v4.enableCaps = !!ec.checked;
        this.rebuildFeed({ rerender: false }).then(function () {
          selfRerank.renderDebug();
          selfRerank.renderTopbar();
          selfRerank.toast("Re-ranked");
        });
        return true;
      }
      return false;
    },

    bindClicks: function () {
      var self = this;
      // Capture phase so nothing can swallow clicks
      document.addEventListener(
        "click",
        function (e) {
          var el = e.target;
          if (!el) return;
          // climb to element with data-action
          while (el && el !== document && !(el.getAttribute && el.getAttribute("data-action"))) {
            el = el.parentNode;
          }
          if (!el || el === document) return;
          // only handle inside phone app (or whole page is fine)
          var handled = self.handleAction(el);
          if (handled) {
            e.preventDefault();
            e.stopPropagation();
          }
        },
        true
      );
      // Persist name while typing (fixes wipe when tapping chips)
      document.addEventListener(
        "input",
        function (e) {
          if (e.target && e.target.id === "pref-name") {
            self.state.prefs.name = String(e.target.value || "");
          }
        },
        true
      );
      document.addEventListener(
        "change",
        function (e) {
          if (e.target && e.target.id === "pref-name") {
            self.syncNameFromInput();
          }
        },
        true
      );
    },

    setClock: function () {
      var el = this.$("#clock");
      if (el) {
        var d = new Date();
        el.textContent = d.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
      }
      // Stable-looking battery for mock status bar (not device telemetry)
      var pctEl = this.$("#battery-pct");
      var fill = this.$("#battery-fill");
      var pct = 87;
      if (pctEl) pctEl.textContent = pct + "%";
      if (fill) fill.style.width = pct + "%";
    },
  };

  window.ColumnPhoneApp = App;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
