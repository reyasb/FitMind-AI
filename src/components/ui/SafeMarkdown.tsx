import React from 'react';

interface SafeMarkdownProps {
  content: string;
}

/**
 * Renders inline **bold**, `code`, and safe line breaks purely as React elements (zero raw HTML injection).
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const segments = text.split(/<br\s*\/?>/gi);
  const out: React.ReactNode[] = [];

  segments.forEach((segment, segIdx) => {
    if (segIdx > 0) {
      out.push(<br key={`${keyPrefix}-br-${segIdx}`} />);
    }
    const tokens = segment.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    tokens.forEach((token, idx) => {
      const key = `${keyPrefix}-${segIdx}-${idx}`;
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        out.push(
          <strong key={key} className="font-semibold text-[#F5F7F2]">
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        out.push(
          <code
            key={key}
            className="rounded bg-[#171E18] px-1.5 py-0.5 font-mono text-[12px] text-[#B6F23A]"
          >
            {token.slice(1, -1)}
          </code>
        );
      } else if (token) {
        out.push(<React.Fragment key={key}>{token}</React.Fragment>);
      }
    });
  });

  return out;
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.split('|').length >= 3;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|(?:\s*:?-{2,}:?\s*\|)+$/.test(trimmed);
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

/**
 * Lightweight, XSS-safe Markdown block renderer for FitMind AI Assistant coaching answers.
 * Supports headings (## / ### / ####), bullet/numbered lists, paragraphs, and comparison tables.
 */
export const SafeMarkdown: React.FC<SafeMarkdownProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Markdown Table block
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#121713]"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[rgba(182,242,58,0.14)] bg-[#171E18]">
                {headers.map((h, hIdx) => (
                  <th
                    key={`th-${hIdx}`}
                    className="px-3 py-2 font-semibold text-[#B6F23A] whitespace-nowrap"
                  >
                    {renderInline(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(182,242,58,0.08)]">
              {rows.map((row, rIdx) => (
                <tr key={`tr-${rIdx}`} className="hover:bg-[#171E18]/50">
                  {headers.map((_, cIdx) => (
                    <td
                      key={`td-${rIdx}-${cIdx}`}
                      className="px-3 py-2 text-[#E2E8DF] align-top"
                    >
                      {renderInline(row[cIdx] ?? '', `td-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings (##, ###, ####)
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blocks.push(
        <h4
          key={`h-${i}`}
          className={
            level === 2
              ? 'pt-2 text-sm font-bold text-[#B6F23A] tracking-tight'
              : 'pt-1.5 text-[13px] font-bold text-[#F5F7F2]'
          }
        >
          {renderInline(text, `h-${i}`)}
        </h4>
      );
      i += 1;
      continue;
    }

    // Unordered list block
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="space-y-1.5 pl-4 list-disc marker:text-[#B6F23A]">
          {items.map((item, idx) => (
            <li key={`li-${startIdx}-${idx}`} className="text-[#E6ECE3] leading-relaxed">
              {renderInline(item, `li-${startIdx}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list block
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${startIdx}`}
          className="space-y-1.5 pl-5 list-decimal marker:text-[#B6F23A] marker:font-mono marker:text-xs"
        >
          {items.map((item, idx) => (
            <li key={`oli-${startIdx}-${idx}`} className="text-[#E6ECE3] leading-relaxed">
              {renderInline(item, `oli-${startIdx}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph block
    const paraLines: string[] = [line];
    const startIdx = i;
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{2,4}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !isTableRow(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={`p-${startIdx}`} className="text-[#EEF3EB] leading-relaxed">
        {renderInline(paraLines.join(' '), `p-${startIdx}`)}
      </p>
    );
  }

  return <div className="space-y-2">{blocks}</div>;
};
