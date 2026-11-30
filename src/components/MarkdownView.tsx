import React, { useMemo, useState } from "react";
import { Check, Copy, Eye } from "lucide-react";
import { parseMarkdown, type Block, type Inline } from "../lib/markdown";
import { copyText } from "../lib/api";

export interface MarkdownColors {
  text: string;
  muted: string;
  border: string;
  codeBg: string;
  accent: string;
}

interface MarkdownViewProps {
  source: string;
  colors: MarkdownColors;
  /** "break" keeps single newlines visible (chat); "space" follows the Markdown spec (documents). */
  softBreaks?: "break" | "space";
  /** Smaller type for chat bubbles. */
  compact?: boolean;
  /** Maps an image src from the document to a loadable URL (e.g. a file inside the linked folder). */
  resolveSrc?: (src: string) => string;
  /** Called for relative links. Return nothing; the click is always prevented for relative links. */
  onRelativeLink?: (href: string) => void;
  /** When given, html / svg / markdown code blocks get a "Preview" button. */
  onPreviewCode?: (lang: string, code: string) => void;
}

const PREVIEWABLE_LANGS = new Set(["html", "htm", "svg", "markdown", "md"]);

function CodeBlock({ lang, code, colors, onPreview }: { lang: string; code: string; colors: MarkdownColors; onPreview?: (lang: string, code: string) => void }) {
  const [copied, setCopied] = useState(false);
  const canPreview = !!onPreview && PREVIEWABLE_LANGS.has(lang.toLowerCase());
  return (
    <div className="my-2 rounded-lg overflow-hidden" style={{ border: `1px solid ${colors.border}` }}>
      <div className="flex items-center gap-2 px-3 py-1 text-[11px]" style={{ backgroundColor: colors.codeBg, color: colors.muted, borderBottom: `1px solid ${colors.border}` }}>
        <span className="font-mono">{lang || "text"}</span>
        <span className="ml-auto flex items-center gap-2">
          {canPreview && (
            <button type="button" onClick={() => onPreview!(lang.toLowerCase(), code)} className="flex items-center gap-1 cursor-pointer font-semibold" style={{ color: colors.accent }} aria-label={`Preview ${lang} code`}>
              <Eye className="h-3 w-3" /> Preview
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              if (await copyText(code)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="flex items-center gap-1 cursor-pointer"
            aria-label="Copy code"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? "Copied" : "Copy"}
          </button>
        </span>
      </div>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed font-mono m-0" style={{ backgroundColor: colors.codeBg, color: colors.text }}>
        {code}
      </pre>
    </div>
  );
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ source, colors, softBreaks = "space", compact = false, resolveSrc, onRelativeLink, onPreviewCode }) => {
  const blocks = useMemo(() => parseMarkdown(source), [source]);

  const isExternal = (href: string) => /^(https?:|mailto:)/i.test(href);

  const renderInline = (nodes: Inline[], keyPrefix: string): React.ReactNode[] =>
    nodes.map((n, i) => {
      const key = `${keyPrefix}-${i}`;
      switch (n.t) {
        case "text":
          return <React.Fragment key={key}>{n.v}</React.Fragment>;
        case "softbreak":
          return softBreaks === "break" ? <br key={key} /> : <React.Fragment key={key}> </React.Fragment>;
        case "br":
          return <br key={key} />;
        case "code":
          return (
            <code key={key} className="px-1 py-0.5 rounded font-mono" style={{ backgroundColor: colors.codeBg, fontSize: "0.88em" }}>
              {n.v}
            </code>
          );
        case "strong":
          return <strong key={key}>{renderInline(n.c, key)}</strong>;
        case "em":
          return <em key={key}>{renderInline(n.c, key)}</em>;
        case "del":
          return <del key={key}>{renderInline(n.c, key)}</del>;
        case "image":
          return (
            <img
              key={key}
              src={resolveSrc ? resolveSrc(n.src) : n.src}
              alt={n.alt}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="inline-block max-w-full h-auto rounded"
            />
          );
        case "link": {
          const href = n.href;
          if (isExternal(href)) {
            return (
              <a key={key} href={href} target="_blank" rel="noopener noreferrer" style={{ color: colors.accent, textDecoration: "underline" }}>
                {renderInline(n.c, key)}
              </a>
            );
          }
          return (
            <a
              key={key}
              href={href}
              style={{ color: colors.accent, textDecoration: "underline" }}
              onClick={(e) => {
                e.preventDefault();
                if (href.startsWith("#")) {
                  document.getElementById(`md-${href.slice(1)}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
                } else onRelativeLink?.(href);
              }}
            >
              {renderInline(n.c, key)}
            </a>
          );
        }
      }
    });

  const headingSize: Record<number, string> = compact
    ? { 1: "1.25em", 2: "1.15em", 3: "1.05em", 4: "1em", 5: "0.95em", 6: "0.9em" }
    : { 1: "1.9em", 2: "1.5em", 3: "1.25em", 4: "1.1em", 5: "1em", 6: "0.95em" };

  const renderBlocks = (list: Block[], keyPrefix: string): React.ReactNode[] =>
    list.map((b, i) => {
      const key = `${keyPrefix}-${i}`;
      switch (b.t) {
        case "heading":
          return React.createElement(
            `h${b.level}`,
            {
              key,
              id: `md-${b.id}`,
              style: {
                fontSize: headingSize[b.level],
                fontWeight: 700,
                lineHeight: 1.25,
                margin: compact ? "0.7em 0 0.35em" : "1.2em 0 0.5em",
                paddingBottom: !compact && b.level <= 2 ? "0.25em" : undefined,
                borderBottom: !compact && b.level <= 2 ? `1px solid ${colors.border}` : undefined,
              },
            },
            renderInline(b.c, key)
          );
        case "para":
          return (
            <p key={key} style={{ margin: compact ? "0.4em 0" : "0.75em 0" }}>
              {renderInline(b.c, key)}
            </p>
          );
        case "code":
          // The Fragment carries the key: a plain function component may not declare a `key` prop, and this keeps the
          // file compiling whether or not React's type definitions are installed.
          return (
            <React.Fragment key={key}>
              <CodeBlock lang={b.lang} code={b.v} colors={colors} onPreview={onPreviewCode} />
            </React.Fragment>
          );
        case "quote":
          return (
            <blockquote key={key} style={{ margin: "0.7em 0", padding: "0.1em 0.9em", borderLeft: `3px solid ${colors.border}`, color: colors.muted }}>
              {renderBlocks(b.c, key)}
            </blockquote>
          );
        case "hr":
          return <hr key={key} style={{ border: 0, borderTop: `1px solid ${colors.border}`, margin: "1.2em 0" }} />;
        case "list": {
          const Tag = b.ordered ? "ol" : "ul";
          return React.createElement(
            Tag,
            { key, start: b.ordered ? b.start : undefined, style: { margin: compact ? "0.35em 0" : "0.6em 0", paddingLeft: "1.5em", listStyleType: b.ordered ? "decimal" : "disc" } },
            b.items.map((item, k) => (
              <li key={`${key}-${k}`} style={{ margin: "0.2em 0", listStyleType: item.checked !== null ? "none" : undefined, marginLeft: item.checked !== null ? "-1.2em" : undefined }}>
                {item.checked !== null && <input type="checkbox" checked={item.checked} readOnly disabled aria-label={item.checked ? "done" : "not done"} style={{ marginRight: "0.5em" }} />}
                {item.c.length === 1 && item.c[0].t === "para" ? renderInline(item.c[0].c, `${key}-${k}`) : renderBlocks(item.c, `${key}-${k}`)}
              </li>
            ))
          );
        }
        case "table":
          return (
            <div key={key} className="my-3 overflow-x-auto">
              <table style={{ borderCollapse: "collapse", fontSize: "0.95em", minWidth: "50%" }}>
                <thead>
                  <tr>
                    {b.head.map((cell, c) => (
                      <th key={c} style={{ textAlign: b.align[c] || "left", padding: "6px 12px", border: `1px solid ${colors.border}`, backgroundColor: colors.codeBg }}>
                        {renderInline(cell, `${key}-h${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => (
                        <td key={c} style={{ textAlign: b.align[c] || "left", padding: "6px 12px", border: `1px solid ${colors.border}` }}>
                          {renderInline(cell, `${key}-${r}-${c}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
      }
    });

  return (
    <div className="break-words" style={{ color: colors.text, fontSize: compact ? "0.875rem" : "0.95rem", lineHeight: 1.6 }}>
      {renderBlocks(blocks, "b")}
    </div>
  );
};
