import { mdToHtml } from "@/lib/markdown";

export default function Markdown({ md }: { md: string }) {
  return (
    <div
      className="prose-coach text-sm"
      dangerouslySetInnerHTML={{ __html: mdToHtml(md) }}
    />
  );
}
