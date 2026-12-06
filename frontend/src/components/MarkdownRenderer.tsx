import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  return (
    <div className={`study-prose space-y-3 ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] border-b border-[var(--pn-border)] pb-2.5 mt-4 mb-3">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-bold text-[var(--pn-navy)] dark:text-[#7CAEFF] mt-6 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-[var(--pn-text)] mt-4 mb-1.5">{children}</h3>
          ),
          p: ({ children }) => <p className="text-sm sm:text-[15px] text-[var(--pn-text)] leading-7">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-[15px] text-[var(--pn-text)]">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 text-sm sm:text-[15px] text-[var(--pn-text)]">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-6">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--pn-navy)] dark:text-white">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-[#3B82F6] bg-[var(--pn-sky)] px-4 py-3 rounded-r-xl text-sm text-[var(--pn-navy)] dark:text-[#E2E8F0] my-3">
              {children}
            </blockquote>
          ),
          code: ({ className: codeClass, children, ...props }) => {
            const isBlock = Boolean(codeClass);
            if (isBlock) {
              return (
                <pre className="p-4 rounded-xl bg-[#182230] border border-[#28374E] overflow-x-auto text-xs font-mono text-[#E2E8F0] my-3">
                  <code className={codeClass} {...props}>
                    {children}
                  </code>
                </pre>
              );
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-[#2563EB] dark:text-[#7CAEFF] font-mono text-xs"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto my-4 rounded-xl border border-[var(--pn-border)]">
              <table className="w-full text-xs border-collapse">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="bg-[var(--pn-surface-subtle)] border-b border-[var(--pn-border)] px-3 py-2 text-left font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-t border-[var(--pn-border)] px-3 py-2 text-[var(--pn-text)]">{children}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
