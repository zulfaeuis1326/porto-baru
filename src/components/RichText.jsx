import { useState } from "react";

// Format tulisan sederhana yang dirender sebagai elemen React (tanpa HTML mentah, jadi aman dari XSS).
const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|!?\[[^\]\n]*\]\((?:https:\/\/[^\s)]+|\/api\/media\/[a-f0-9]{24})\))/g;

function inline(text) {
  return text.split(INLINE).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    const [, image, label, url] = part.match(/^(!?)\[([^\]]*)\]\((.+)\)$/);
    if (image) return <img key={index} src={url} alt={label} loading="lazy" />;
    return <a key={index} href={url} target="_blank" rel="noopener noreferrer">{label || url}</a>;
  });
}

function CodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="code-block">
      <div className="code-head"><span>{language || "kode"}</span><button type="button" onClick={copy}>{copied ? "Tersalin" : "Salin"}</button></div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function parseBlocks(source) {
  const lines = source.split("\n");
  const blocks = [];
  let index = 0;
  const takeWhile = (pattern) => {
    const taken = [];
    while (index < lines.length && pattern.test(lines[index])) taken.push(lines[index++].replace(pattern, ""));
    return taken;
  };
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (line.startsWith("```")) {
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) code.push(lines[index++]);
      index += 1;
      blocks.push({ type: "code", language: line.slice(3).trim(), text: code.join("\n") });
    } else if (/^#{1,3} /.test(line)) {
      blocks.push({ type: line.startsWith("### ") ? "h3" : "h2", text: line.replace(/^#+ /, "") });
      index += 1;
    } else if (/^[-*] /.test(line)) blocks.push({ type: "ul", items: takeWhile(/^[-*] /) });
    else if (/^\d+\. /.test(line)) blocks.push({ type: "ol", items: takeWhile(/^\d+\. /) });
    else if (/^> ?/.test(line)) blocks.push({ type: "quote", text: takeWhile(/^> ?/).join("\n") });
    else {
      const paragraph = [lines[index++]];
      while (index < lines.length && lines[index].trim() && !/^(```|#{1,3} |[-*] |\d+\. |>)/.test(lines[index])) paragraph.push(lines[index++]);
      blocks.push({ type: "p", text: paragraph.join("\n") });
    }
  }
  return blocks;
}

function RichText({ source }) {
  return (
    <div className="rich-text">
      {parseBlocks(source || "").map((block, index) => {
        if (block.type === "code") return <CodeBlock key={index} code={block.text} language={block.language} />;
        if (block.type === "h2") return <h2 key={index}>{inline(block.text)}</h2>;
        if (block.type === "h3") return <h3 key={index}>{inline(block.text)}</h3>;
        if (block.type === "ul") return <ul key={index}>{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ul>;
        if (block.type === "ol") return <ol key={index}>{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ol>;
        if (block.type === "quote") return <blockquote key={index}>{inline(block.text)}</blockquote>;
        return <p key={index}>{inline(block.text)}</p>;
      })}
    </div>
  );
}

export default RichText;
