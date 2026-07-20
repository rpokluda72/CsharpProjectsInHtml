/*
 * Shared shell logic for "ProjectsInHtml" sites (any language). Expects a global SITE_DATA object
 * (defined by data/data.js) of the shape:
 *   { generatedAt, sourceRoot, siteTitle, files: [ {id, project, relPath,
 *     name, ext, content?, imgSrc?, lines?}, ... ] }
 * A file's `id` is its slash-separated path relative to sourceRoot and
 * doubles as the tree path. Text files (cs/md/html) carry `content`;
 * images carry `imgSrc` (path to the copied file under dist/images/).
 */
(function () {
  "use strict";

  const FILES = (window.SITE_DATA && window.SITE_DATA.files) || [];
  const FILES_BY_ID = Object.fromEntries(FILES.map(f => [f.id, f]));

  // ---------------------------------------------------------------------
  // Tree building (mirrors the on-disk folder structure)
  // ---------------------------------------------------------------------
  function buildTree(files) {
    const root = { name: "root", type: "dir", children: {}, path: "" };
    files.forEach(f => {
      const parts = f.id.split("/");
      let node = root;
      let pathSoFar = "";
      parts.forEach((part, i) => {
        pathSoFar = pathSoFar ? pathSoFar + "/" + part : part;
        const isLeaf = i === parts.length - 1;
        if (isLeaf) {
          node.children[part] = { name: part, type: "file", file: f, path: pathSoFar };
        } else {
          if (!node.children[part]) node.children[part] = { name: part, type: "dir", children: {}, path: pathSoFar };
          node = node.children[part];
        }
      });
    });
    return root;
  }

  const TREE = buildTree(FILES);

  let activeFileId = null;
  let expandedState = {}; // path -> bool (true = expanded); default expanded

  function isExpanded(path) {
    return expandedState[path] !== false;
  }

  function iconFor(node) {
    if (node.type === "dir") return "\u{1F4C1}"; // folder
    const ext = node.file.ext;
    if (ext === "pdf") return "\u{1F4D5}"; // closed book - checked before the generic preview fallback
    if (node.file.preview) return "\u{1F5A5}\u{FE0F}"; // rendered preview page
    if (ext === "cs") return "\u{1F4C4}";
    if (ext === "py") return "\u{1F40D}";
    if (ext === "md") return "\u{1F4DD}";
    if (ext === "png") return "\u{1F5BC}\u{FE0F}";
    if (ext === "html") return "\u{1F310}";
    if (ext === "css") return "\u{1F3A8}";
    if (ext === "json") return "\u{1F9FE}";
    if (ext === "txt") return "\u{1F4C4}";
    return "\u{1F4C4}";
  }

  // ---------------------------------------------------------------------
  // Left panel: content search + tree rendering
  // ---------------------------------------------------------------------
  function countOccurrences(text, term) {
    if (!term || !text) return 0;
    const lower = text.toLowerCase();
    const q = term.toLowerCase();
    let count = 0, idx = 0;
    while ((idx = lower.indexOf(q, idx)) !== -1) { count++; idx += q.length; }
    return count;
  }

  function nodeMatchCount(node, term) {
    if (node.type === "file") return countOccurrences(node.file.content, term);
    return Object.values(node.children).reduce((sum, c) => sum + nodeMatchCount(c, term), 0);
  }

  function renderTree(node, container, filterQuery) {
    const entries = Object.values(node.children).sort((a, b) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    entries.forEach(child => {
      const matchCount = filterQuery ? nodeMatchCount(child, filterQuery) : null;
      if (filterQuery && matchCount === 0) return;

      const wrap = document.createElement("div");
      wrap.className = "tree-node" + (child.type === "dir" && !isExpanded(child.path) && !filterQuery ? " collapsed" : "");
      wrap.dataset.path = child.path;

      const row = document.createElement("div");
      row.className = "tree-row";
      if (child.type === "file" && child.file.id === activeFileId) row.classList.add("active");

      const badge = filterQuery ? `<span class="count-badge">${matchCount}</span>` : "";
      const nameHtml = Highlighter.escapeHtml(child.name);

      if (child.type === "dir") {
        row.innerHTML = `<span class="chevron">▾</span><span class="icon">${iconFor(child)}</span><span class="label">${nameHtml}</span>${badge}`;
        row.addEventListener("click", () => {
          expandedState[child.path] = !isExpanded(child.path);
          rerenderTree();
        });
      } else {
        row.innerHTML = `<span class="chevron" style="visibility:hidden">▾</span><span class="icon">${iconFor(child)}</span><span class="label">${nameHtml}</span>${badge}`;
        row.addEventListener("click", () => openFile(child.file.id, filterQuery));
      }

      wrap.appendChild(row);

      if (child.type === "dir") {
        const childrenEl = document.createElement("div");
        childrenEl.className = "tree-children";
        renderTree(child, childrenEl, filterQuery);
        wrap.appendChild(childrenEl);
      }

      container.appendChild(wrap);
    });
  }

  function rerenderTree() {
    const treeRoot = document.getElementById("treeRoot");
    treeRoot.innerHTML = "";
    const query = document.getElementById("treeSearch").value.trim();
    renderTree(TREE, treeRoot, query || null);
    const summary = document.getElementById("treeSearchSummary");
    if (query) {
      let fileCount = 0, occCount = 0;
      FILES.forEach(f => {
        const c = countOccurrences(f.content, query);
        if (c > 0) { fileCount++; occCount += c; }
      });
      summary.textContent = `${fileCount} file(s), ${occCount} match(es) for “${query}”`;
    } else {
      summary.textContent = "";
    }
    document.getElementById("treeSearchClear").classList.toggle("visible", !!query);
  }

  function setAllExpanded(value) {
    function walk(node) {
      if (node.type === "dir") {
        expandedState[node.path] = value;
        Object.values(node.children).forEach(walk);
      }
    }
    Object.values(TREE.children).forEach(walk);
    rerenderTree();
  }

  function focusProject(projectName) {
    expandedState[projectName] = true;
    rerenderTree();
    const el = document.querySelector('.tree-node[data-path="' + CSS.escape(projectName) + '"] > .tree-row');
    if (el) el.scrollIntoView({ block: "center" });
  }

  // ---------------------------------------------------------------------
  // Main panel
  // ---------------------------------------------------------------------
  function breadcrumbHtml(file) {
    const parts = file.id.split("/");
    return parts.map((p, i) => {
      const isLast = i === parts.length - 1;
      return (i > 0 ? '<span class="sep">›</span>' : "") + (isLast ? '<span class="current">' + Highlighter.escapeHtml(p) + "</span>" : Highlighter.escapeHtml(p));
    }).join("");
  }

  function resolveRelativeId(baseId, rel) {
    if (/^([a-z]+:)?\/\//i.test(rel) || rel.startsWith("data:") || rel.startsWith("/")) return null;
    const baseParts = baseId.split("/");
    baseParts.pop();
    rel.split("/").forEach(p => {
      if (p === "" || p === ".") return;
      if (p === "..") baseParts.pop(); else baseParts.push(p);
    });
    return baseParts.join("/");
  }

  function makeImgResolver(file) {
    return function (src) {
      const resolvedId = resolveRelativeId(file.id, src);
      if (!resolvedId) return src;
      const target = FILES_BY_ID[resolvedId];
      return target && target.imgSrc ? target.imgSrc : src;
    };
  }

  let currentSearch = { matches: [], index: -1, term: "" };

  function openFile(id, incomingSearchTerm) {
    activeFileId = id;
    const file = FILES_BY_ID[id];
    if (!file) return;

    document.getElementById("breadcrumb").innerHTML = breadcrumbHtml(file);
    const content = document.getElementById("mainContent");
    const copyBtn = document.getElementById("copyBtn");
    const pageSearch = document.getElementById("pageSearch");

    if (file.preview) {
      copyBtn.style.display = "none";
      pageSearch.style.display = "none";
      content.innerHTML =
        '<div class="file-title">' + Highlighter.escapeHtml(file.name) + '</div>' +
        '<div class="file-meta">' + Highlighter.escapeHtml(file.relPath) + ' — rendered preview · ' +
        '<a href="' + Highlighter.escapeHtml(file.previewSrc) + '" target="_blank" rel="noopener">open in new tab ↗</a></div>' +
        '<iframe class="preview-frame" src="' + Highlighter.escapeHtml(file.previewSrc) + '" title="' + Highlighter.escapeHtml(file.name) + '"></iframe>';
    } else if (file.ext === "png") {
      copyBtn.style.display = "none";
      pageSearch.style.display = "none";
      content.innerHTML =
        '<div class="file-title">' + Highlighter.escapeHtml(file.name) + '</div>' +
        '<div class="file-meta">' + Highlighter.escapeHtml(file.relPath) + '</div>' +
        '<div class="image-view"><img id="mainImage" src="' + Highlighter.escapeHtml(file.imgSrc) + '" alt="' + Highlighter.escapeHtml(file.name) + '"></div>';
      document.getElementById("mainImage").addEventListener("click", () => openLightbox(file.imgSrc, file.name));
    } else if (file.ext === "md") {
      copyBtn.style.display = "inline-flex";
      copyBtn.classList.remove("copied");
      copyBtn.textContent = "\u{1F4CB} Copy";
      pageSearch.style.display = "flex";
      const html = Highlighter.renderMarkdown(file.content, makeImgResolver(file));
      content.innerHTML =
        '<div class="file-title">' + Highlighter.escapeHtml(file.name) + '</div>' +
        '<div class="file-meta">' + Highlighter.escapeHtml(file.relPath) + '</div>' +
        '<div class="markdown-body" id="searchTarget">' + html + '</div>';
      wireImageZoom(content);
    } else {
      copyBtn.style.display = "inline-flex";
      copyBtn.classList.remove("copied");
      copyBtn.textContent = "\u{1F4CB} Copy code";
      pageSearch.style.display = "flex";
      const html = Highlighter.highlightByExt(file.content, file.ext);
      const lineCount = file.content.split("\n").length;
      content.innerHTML =
        '<div class="file-title">' + Highlighter.escapeHtml(file.name) + '</div>' +
        '<div class="file-meta">' + Highlighter.escapeHtml(file.relPath) + ' — ' + lineCount + ' lines</div>' +
        '<pre class="code-block"><div class="code-lines" id="searchTarget">' + html + '</div></pre>';
    }

    resetPageSearch();
    if (incomingSearchTerm && file.ext !== "png" && !file.preview) {
      document.getElementById("pageSearchInput").value = incomingSearchTerm;
      runPageSearch(incomingSearchTerm);
    }
    rerenderTree();
  }

  function wireImageZoom(container) {
    container.querySelectorAll("img").forEach(img => {
      img.style.cursor = "zoom-in";
      img.addEventListener("click", () => openLightbox(img.getAttribute("src"), img.getAttribute("alt") || ""));
    });
  }

  function openLightbox(src, alt) {
    document.getElementById("lightboxImg").setAttribute("src", src);
    document.getElementById("lightboxImg").setAttribute("alt", alt);
    document.getElementById("lightbox").classList.remove("hidden");
  }

  document.getElementById("copyBtn").addEventListener("click", () => {
    const file = FILES_BY_ID[activeFileId];
    if (!file || !file.content) return;
    navigator.clipboard.writeText(file.content).then(() => {
      const btn = document.getElementById("copyBtn");
      const original = btn.textContent;
      btn.textContent = "✅ Copied!";
      btn.classList.add("copied");
      setTimeout(() => { btn.textContent = original; btn.classList.remove("copied"); }, 1500);
    });
  });

  // ---------------------------------------------------------------------
  // In-page ("find in page") search
  // ---------------------------------------------------------------------
  function resetPageSearch() {
    currentSearch = { matches: [], index: -1, term: "" };
    document.getElementById("pageSearchInput").value = "";
    document.getElementById("pageSearchCount").textContent = "";
    const container = document.getElementById("searchTarget");
    if (container) {
      container.querySelectorAll("mark.search-hit").forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
      container.normalize();
    }
  }

  function runPageSearch(term) {
    const container = document.getElementById("searchTarget");
    if (!container) return;
    container.querySelectorAll("mark.search-hit").forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
    container.normalize();

    currentSearch = { matches: [], index: -1, term };
    if (!term) { updateSearchCount(); return; }

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) textNodes.push(n);

    const lower = term.toLowerCase();
    textNodes.forEach(node => {
      const text = node.nodeValue;
      const lowerText = text.toLowerCase();
      let start = 0, idx;
      const pieces = [];
      while ((idx = lowerText.indexOf(lower, start)) !== -1) {
        pieces.push([idx, idx + term.length]);
        start = idx + term.length;
      }
      if (!pieces.length) return;
      const frag = document.createDocumentFragment();
      let lastEnd = 0;
      pieces.forEach(([s, e]) => {
        if (s > lastEnd) frag.appendChild(document.createTextNode(text.slice(lastEnd, s)));
        const mark = document.createElement("mark");
        mark.className = "search-hit";
        mark.textContent = text.slice(s, e);
        frag.appendChild(mark);
        currentSearch.matches.push(mark);
        lastEnd = e;
      });
      if (lastEnd < text.length) frag.appendChild(document.createTextNode(text.slice(lastEnd)));
      node.parentNode.replaceChild(frag, node);
    });

    if (currentSearch.matches.length) {
      currentSearch.index = 0;
      focusMatch();
    }
    updateSearchCount();
  }

  function focusMatch() {
    currentSearch.matches.forEach(m => m.classList.remove("current"));
    const m = currentSearch.matches[currentSearch.index];
    if (m) {
      m.classList.add("current");
      m.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    updateSearchCount();
  }

  function updateSearchCount() {
    const el = document.getElementById("pageSearchCount");
    if (!currentSearch.term) { el.textContent = ""; return; }
    if (!currentSearch.matches.length) { el.textContent = "0 / 0"; return; }
    el.textContent = (currentSearch.index + 1) + " / " + currentSearch.matches.length;
  }

  document.getElementById("pageSearchInput").addEventListener("input", e => runPageSearch(e.target.value));
  document.getElementById("pageSearchInput").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!currentSearch.matches.length) return;
      currentSearch.index = e.shiftKey
        ? (currentSearch.index - 1 + currentSearch.matches.length) % currentSearch.matches.length
        : (currentSearch.index + 1) % currentSearch.matches.length;
      focusMatch();
    } else if (e.key === "Escape") {
      resetPageSearch();
    }
  });
  document.getElementById("pageSearchNext").addEventListener("click", () => {
    if (!currentSearch.matches.length) return;
    currentSearch.index = (currentSearch.index + 1) % currentSearch.matches.length;
    focusMatch();
  });
  document.getElementById("pageSearchPrev").addEventListener("click", () => {
    if (!currentSearch.matches.length) return;
    currentSearch.index = (currentSearch.index - 1 + currentSearch.matches.length) % currentSearch.matches.length;
    focusMatch();
  });
  document.getElementById("pageSearchClear").addEventListener("click", resetPageSearch);

  // ---------------------------------------------------------------------
  // Left-panel content search / collapse / expand
  // ---------------------------------------------------------------------
  document.getElementById("treeSearch").addEventListener("input", rerenderTree);
  document.getElementById("treeSearchClear").addEventListener("click", () => {
    document.getElementById("treeSearch").value = "";
    rerenderTree();
  });
  document.getElementById("collapseAllBtn").addEventListener("click", () => setAllExpanded(false));
  document.getElementById("expandAllBtn").addEventListener("click", () => setAllExpanded(true));

  // ---------------------------------------------------------------------
  // Welcome / home view
  // ---------------------------------------------------------------------
  function showWelcome() {
    activeFileId = null;
    document.getElementById("breadcrumb").textContent = "Select a file from the left panel";
    document.getElementById("copyBtn").style.display = "none";
    document.getElementById("pageSearch").style.display = "none";

    const byProject = {};
    FILES.forEach(f => {
      (byProject[f.project] = byProject[f.project] || []).push(f);
    });
    const projects = Object.keys(byProject).sort();

    const primaryExt = (window.SITE_DATA && window.SITE_DATA.primaryExt) || null;
    const siteTitle = (window.SITE_DATA && window.SITE_DATA.siteTitle) || "My Projects";

    const cards = projects.map(p => {
      const files = byProject[p];
      const primaryCount = primaryExt ? files.filter(f => f.ext === primaryExt).length : null;
      const countLabel = primaryExt ? primaryCount + ' .' + primaryExt : files.length + ' file(s)';
      return '<div class="proj-card" data-project="' + Highlighter.escapeHtml(p) + '">' +
        '<div class="name">\u{1F4C1} ' + Highlighter.escapeHtml(p) + '</div>' +
        '<div class="meta">' + files.length + ' file(s) · ' + countLabel + '</div>' +
        '</div>';
    }).join("");

    document.getElementById("mainContent").innerHTML =
      '<div class="welcome">' +
      '<h2 style="margin-bottom:2px">' + Highlighter.escapeHtml(siteTitle) + '</h2>' +
      '<div class="file-meta">' + FILES.length + ' files across ' + projects.length + ' project(s). Pick a project below or browse the tree on the left.</div>' +
      '<div class="proj-grid">' + cards + '</div>' +
      '</div>';

    document.querySelectorAll(".proj-card").forEach(el => {
      el.addEventListener("click", () => focusProject(el.dataset.project));
    });
    rerenderTree();
  }

  document.getElementById("homeBtn").addEventListener("click", showWelcome);

  // ---------------------------------------------------------------------
  // Theme toggle
  // ---------------------------------------------------------------------
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("pih-theme", theme);
  }
  document.getElementById("themeToggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });
  applyTheme(localStorage.getItem("pih-theme") || "dark");

  // ---------------------------------------------------------------------
  // Lightbox
  // ---------------------------------------------------------------------
  document.getElementById("lightbox").addEventListener("click", () => {
    document.getElementById("lightbox").classList.add("hidden");
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") document.getElementById("lightbox").classList.add("hidden");
  });

  // ---------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------
  const projectCount = new Set(FILES.map(f => f.project)).size;
  document.getElementById("headerSubtitle").textContent = FILES.length + " files · " + projectCount + " projects";
  document.getElementById("statsLine").textContent = FILES.length + " files · " + projectCount + " projects";
  rerenderTree();
  showWelcome();
})();
