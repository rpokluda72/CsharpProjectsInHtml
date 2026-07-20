/*
 * Self-contained syntax highlighter for C#, Python, HTML/markup and a small
 * Markdown renderer. No external dependencies - used both by the generator
 * (Node) and directly in the browser.
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  root.Highlighter = mod;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // ---------------------------------------------------------------------
  // Generic helper: turn a flat token list [[text, cssClassOrNull], ...]
  // into per-line HTML, so tokens that contain literal newlines (block
  // comments, verbatim strings) still produce correctly wrapped lines with
  // CSS-driven line numbers.
  // ---------------------------------------------------------------------
  function tokensToHtml(tokens) {
    var lines = [[]];
    tokens.forEach(function (tok) {
      var text = tok[0], cls = tok[1];
      var parts = text.split("\n");
      parts.forEach(function (part, i) {
        if (i > 0) lines.push([]);
        if (part.length) lines[lines.length - 1].push([part, cls]);
      });
    });
    var html = lines.map(function (line) {
      var code = line
        .map(function (seg) {
          var text = escapeHtml(seg[0]);
          return seg[1] ? '<span class="' + seg[1] + '">' + text + "</span>" : text;
        })
        .join("");
      return '<div class="line"><span class="ln"></span><span class="code">' + (code || "") + "</span></div>";
    });
    return html.join("");
  }

  function buildMasterRegex(defs) {
    var pattern = defs.map(function (d) { return "(?<" + d.name + ">" + d.re + ")"; }).join("|");
    return new RegExp(pattern, "gm");
  }

  // ---------------------------------------------------------------------
  // C#
  // ---------------------------------------------------------------------
  var CS_KEYWORDS = [
    "abstract","and","args","as","ascending","async","await","base","bool","break","by","byte",
    "case","catch","char","checked","class","const","continue","decimal","default","delegate",
    "descending","do","double","dynamic","else","enum","equals","event","explicit","extern",
    "false","file","finally","fixed","float","for","foreach","from","get","global","goto",
    "group","if","implicit","in","init","int","interface","internal","into","is","join","let",
    "lock","long","namespace","new","nint","not","notnull","nuint","null","object","on",
    "operator","or","orderby","out","override","params","partial","private","protected",
    "public","readonly","record","ref","required","return","sbyte","scoped","sealed","select",
    "set","short","sizeof","stackalloc","static","string","struct","switch","this","throw",
    "true","try","typeof","uint","ulong","unchecked","unmanaged","unsafe","ushort","using",
    "value","var","virtual","void","volatile","when","where","while","with","yield"
  ];

  var csRegex = buildMasterRegex([
    { name: "attr", re: "^[ \\t]*\\[[A-Za-z_][\\w.]*(?:\\([^\\]]*\\))?\\]\\s*$" },
    { name: "doc", re: "\\/\\/\\/.*" },
    { name: "linecom", re: "\\/\\/.*" },
    { name: "blockcom", re: "\\/\\*[\\s\\S]*?\\*\\/" },
    { name: "pre", re: "^[ \\t]*#.*$" },
    { name: "vistr", re: '(?:\\$@|@\\$)"(?:[^"]|"")*"' },
    { name: "vstr", re: '@"(?:[^"]|"")*"' },
    { name: "istr", re: '\\$"(?:[^"\\\\\\n]|\\\\.)*"' },
    { name: "str", re: '"(?:[^"\\\\\\n]|\\\\.)*"' },
    { name: "chr", re: "'(?:[^'\\\\\\n]|\\\\.)*'" },
    { name: "num", re: "\\b0[xX][0-9a-fA-F_]+[uUlL]*\\b|\\b0[bB][01_]+[uUlL]*\\b|\\b\\d[\\d_]*(?:\\.[\\d_]+)?(?:[eE][+-]?\\d+)?[fFdDmMuUlL]*\\b" },
    { name: "kw", re: "\\b(?:" + CS_KEYWORDS.join("|") + ")\\b" },
    { name: "ident", re: "\\b[A-Za-z_]\\w*\\b" }
  ]);

  function highlightCSharp(code) {
    var tokens = [];
    var lastIndex = 0;
    csRegex.lastIndex = 0;
    var m;
    while ((m = csRegex.exec(code))) {
      if (m.index > lastIndex) tokens.push([code.slice(lastIndex, m.index), null]);
      var g = m.groups;
      if (g.attr) tokens.push([m[0], "tok-attr"]);
      else if (g.doc) tokens.push([m[0], "tok-doc"]);
      else if (g.linecom) tokens.push([m[0], "tok-com"]);
      else if (g.blockcom) tokens.push([m[0], "tok-com"]);
      else if (g.pre) tokens.push([m[0], "tok-pre"]);
      else if (g.vistr || g.vstr || g.istr || g.str) tokens.push([m[0], "tok-str"]);
      else if (g.chr) tokens.push([m[0], "tok-chr"]);
      else if (g.num) tokens.push([m[0], "tok-num"]);
      else if (g.kw) tokens.push([m[0], "tok-kw"]);
      else if (g.ident) {
        var name = m[0];
        var after = code.slice(csRegex.lastIndex, csRegex.lastIndex + 40);
        if (/^\s*\(/.test(after)) tokens.push([name, "tok-method"]);
        else if (/^[A-Z]/.test(name)) tokens.push([name, "tok-type"]);
        else tokens.push([name, null]);
      }
      lastIndex = csRegex.lastIndex;
      if (m.index === csRegex.lastIndex) csRegex.lastIndex++;
    }
    if (lastIndex < code.length) tokens.push([code.slice(lastIndex), null]);
    return tokensToHtml(tokens);
  }

  // ---------------------------------------------------------------------
  // Python
  // ---------------------------------------------------------------------
  var PY_KEYWORDS = [
    "def","class","import","from","as","if","elif","else","for","while","try",
    "except","finally","with","lambda","return","yield","pass","break","continue",
    "global","nonlocal","del","assert","raise","in","is","not","and","or",
    "None","True","False","async","await","match","case","self","cls"
  ];

  var pyRegex = buildMasterRegex([
    { name: "decorator", re: "^[ \\t]*@[A-Za-z_][\\w.]*(?:\\([^)]*\\))?\\s*$" },
    { name: "comment", re: "#.*" },
    { name: "tstr", re: "(?:[rRbBuUfF]{1,2})?(?:'''[\\s\\S]*?'''|\"\"\"[\\s\\S]*?\"\"\")" },
    { name: "str", re: '(?:[rRbBuUfF]{1,2})?(?:"(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)*\')' },
    { name: "num", re: "\\b0[xX][0-9a-fA-F_]+\\b|\\b0[oO][0-7_]+\\b|\\b0[bB][01_]+\\b|\\b\\d[\\d_]*(?:\\.[\\d_]+)?(?:[eE][+-]?\\d+)?[jJ]?\\b|\\.\\d[\\d_]*(?:[eE][+-]?\\d+)?[jJ]?\\b" },
    { name: "kw", re: "\\b(?:" + PY_KEYWORDS.join("|") + ")\\b" },
    { name: "ident", re: "\\b[A-Za-z_]\\w*\\b" }
  ]);

  function highlightPython(code) {
    var tokens = [];
    var lastIndex = 0;
    pyRegex.lastIndex = 0;
    var m;
    while ((m = pyRegex.exec(code))) {
      if (m.index > lastIndex) tokens.push([code.slice(lastIndex, m.index), null]);
      var g = m.groups;
      if (g.decorator) tokens.push([m[0], "tok-attr"]);
      else if (g.comment) tokens.push([m[0], "tok-com"]);
      else if (g.tstr || g.str) tokens.push([m[0], "tok-str"]);
      else if (g.num) tokens.push([m[0], "tok-num"]);
      else if (g.kw) tokens.push([m[0], "tok-kw"]);
      else if (g.ident) {
        var name = m[0];
        var after = code.slice(pyRegex.lastIndex, pyRegex.lastIndex + 40);
        if (/^\s*\(/.test(after)) tokens.push([name, "tok-method"]);
        else if (/^[A-Z]/.test(name)) tokens.push([name, "tok-type"]);
        else tokens.push([name, null]);
      }
      lastIndex = pyRegex.lastIndex;
      if (m.index === pyRegex.lastIndex) pyRegex.lastIndex++;
    }
    if (lastIndex < code.length) tokens.push([code.slice(lastIndex), null]);
    return tokensToHtml(tokens);
  }

  // ---------------------------------------------------------------------
  // Generic markup (HTML)
  // ---------------------------------------------------------------------
  var markupRegex = buildMasterRegex([
    { name: "com", re: "<!--[\\s\\S]*?-->" },
    { name: "tag", re: "<\\/?[A-Za-z][\\w:.-]*" },
    { name: "attrname", re: "(?<=\\s)[A-Za-z_:][\\w:.-]*(?=\\s*=)" },
    { name: "str", re: '"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'' },
    { name: "close", re: "\\/?>" }
  ]);

  function highlightMarkup(code) {
    var tokens = [];
    var lastIndex = 0;
    markupRegex.lastIndex = 0;
    var m;
    while ((m = markupRegex.exec(code))) {
      if (m.index > lastIndex) tokens.push([code.slice(lastIndex, m.index), null]);
      var g = m.groups;
      if (g.com) tokens.push([m[0], "tok-com"]);
      else if (g.tag) tokens.push([m[0], "tok-kw"]);
      else if (g.attrname) tokens.push([m[0], "tok-attr"]);
      else if (g.str) tokens.push([m[0], "tok-str"]);
      else if (g.close) tokens.push([m[0], "tok-kw"]);
      lastIndex = markupRegex.lastIndex;
      if (m.index === markupRegex.lastIndex) markupRegex.lastIndex++;
    }
    if (lastIndex < code.length) tokens.push([code.slice(lastIndex), null]);
    return tokensToHtml(tokens);
  }

  function highlightPlain(code) {
    return tokensToHtml([[code, null]]);
  }

  function highlightByExt(code, ext) {
    switch ((ext || "").toLowerCase()) {
      case "cs": return highlightCSharp(code);
      case "py": return highlightPython(code);
      case "html": case "htm": return highlightMarkup(code);
      default: return highlightPlain(code);
    }
  }

  // ---------------------------------------------------------------------
  // Minimal Markdown -> HTML (headers, bold/italic/code, links, images,
  // lists, blockquotes, fenced code blocks, hr, paragraphs, tables)
  // ---------------------------------------------------------------------
  function renderInline(text, imgResolver) {
    text = escapeHtml(text);
    text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function (whole, alt, src) {
      var resolved = imgResolver ? (imgResolver(src) || src) : src;
      return '<img alt="' + alt + '" src="' + resolved + '">';
    });
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    text = text.replace(/(?<!_)_([^_]+)_(?!_)/g, "<em>$1</em>");
    return text;
  }

  function renderMarkdown(md, imgResolver) {
    var lines = md.replace(/\r\n/g, "\n").split("\n");
    var out = [];
    var i = 0;
    var paraBuf = [];
    var listStack = null; // {type, indent}

    function flushPara() {
      if (paraBuf.length) {
        out.push("<p>" + renderInline(paraBuf.join(" "), imgResolver) + "</p>");
        paraBuf = [];
      }
    }
    function closeList() {
      if (listStack) { out.push(listStack === "ol" ? "</ol>" : "</ul>"); listStack = null; }
    }

    while (i < lines.length) {
      var line = lines[i];

      // fenced code block
      var fence = line.match(/^```\s*([\w#+-]*)\s*$/);
      if (fence) {
        flushPara(); closeList();
        var lang = fence[1];
        var codeLines = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) { codeLines.push(lines[i]); i++; }
        i++; // skip closing fence
        var codeText = codeLines.join("\n");
        var codeHtml = /^cs$|^csharp$/i.test(lang) ? highlightCSharp(codeText)
          : /^py$|^python$/i.test(lang) ? highlightPython(codeText)
          : /^html?$/i.test(lang) ? highlightMarkup(codeText)
          : tokensToHtml([[codeText, null]]);
        out.push('<pre class="code-block"><div class="code-lines">' + codeHtml + "</div></pre>");
        continue;
      }

      if (/^\s*$/.test(line)) { flushPara(); closeList(); i++; continue; }

      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        flushPara(); closeList();
        var level = h[1].length;
        out.push("<h" + level + ">" + renderInline(h[2], imgResolver) + "</h" + level + ">");
        i++; continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushPara(); closeList();
        out.push("<hr>"); i++; continue;
      }

      var bq = line.match(/^>\s?(.*)$/);
      if (bq) {
        flushPara(); closeList();
        var bqLines = [bq[1]];
        i++;
        while (i < lines.length && /^>\s?/.test(lines[i])) { bqLines.push(lines[i].replace(/^>\s?/, "")); i++; }
        out.push("<blockquote><p>" + renderInline(bqLines.join(" "), imgResolver) + "</p></blockquote>");
        continue;
      }

      var ul = line.match(/^\s*[-*+]\s+(.*)$/);
      var ol = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        var type = ul ? "ul" : "ol";
        if (listStack !== type) { closeList(); out.push(type === "ul" ? "<ul>" : "<ol>"); listStack = type; }
        out.push("<li>" + renderInline((ul || ol)[1], imgResolver) + "</li>");
        i++; continue;
      }
      closeList();

      paraBuf.push(line);
      i++;
    }
    flushPara(); closeList();
    return out.join("\n");
  }

  return {
    escapeHtml: escapeHtml,
    highlightCSharp: highlightCSharp,
    highlightPython: highlightPython,
    highlightMarkup: highlightMarkup,
    highlightPlain: highlightPlain,
    highlightByExt: highlightByExt,
    renderMarkdown: renderMarkdown,
    tokensToHtml: tokensToHtml
  };
});
