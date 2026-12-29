import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, PageHeader } from "@/components/app/ui";
import { parsePlan, planProblem, readPlanDoc, savePlanDoc, type Block } from "@/lib/plan-doc";

/** The person's written plan, to read alongside the log. */
export default function PlanPage() {
  const doc = useLiveQuery(async () => ({ saved: await readPlanDoc() }), []);
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  if (!doc) return null;
  const sections = doc.saved ? parsePlan(doc.saved.text) : [];

  async function choose(file: File) {
    try {
      const text = await file.text();
      const problem = planProblem(text);
      if (!problem) await savePlanDoc({ text });
      setMessage(problem);
    } catch {
      setMessage("Couldn't save that file. Try again.");
    }
  }

  return (
    <div>
      <PageHeader title="Training plan" subtitle={doc.saved ? undefined : "Keep your written plan here. It's saved with your workouts and only you can see it."} />
      {sections.map((s, i) =>
        s.title ? (
          <details key={i} className="group border-t border-foreground">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2 font-semibold [&::-webkit-details-marker]:hidden">
              {s.title}
              <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <Blocks blocks={s.blocks} />
          </details>
        ) : (
          <Blocks key={i} blocks={s.blocks} />
        ),
      )}
      <div className="mt-4 flex gap-2 border-t border-foreground pt-4">
        <Button variant={doc.saved ? undefined : "primary"} onClick={() => input.current?.click()}>
          {doc.saved ? "Replace plan" : "Choose plan file"}
        </Button>
        {doc.saved && <Button onClick={() => window.confirm("Remove this plan from the tracker? Your workouts stay.") && void savePlanDoc(null)}>Remove</Button>}
        <input
          ref={input}
          type="file"
          aria-label="Plan file"
          accept=".txt,.md,text/plain"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void choose(file);
          }}
        />
      </div>
      {message && <p role="alert" className="mt-3 text-sm">{message}</p>}
    </div>
  );
}

/** Bold text and web links; everything else stays as written. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\))/).map((part, i) => {
    const link = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
    if (link)
      return (
        <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
          {link[1]}
        </a>
      );
    return part.startsWith("**") && part.length > 4 ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part;
  });
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-3 pb-5 text-[15px] leading-relaxed [overflow-wrap:anywhere]">
      {blocks.map((b, i) => {
        if (b.kind === "h1") return <h2 key={i} className="font-display text-[26px] leading-tight">{b.text}</h2>;
        if (b.kind === "h3") return <h3 key={i} className="pt-2 font-semibold">{b.text}</h3>;
        if (b.kind === "p") return <p key={i}>{inline(b.text)}</p>;
        if (b.kind === "ul" || b.kind === "ol") {
          const List = b.kind;
          return (
            <List key={i} className={`space-y-2 pl-5 ${b.kind === "ul" ? "list-disc" : "list-decimal"}`}>
              {b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}
            </List>
          );
        }
        // Each row stacks under its first cell, which reads better on a phone than narrow columns.
        return (
          <dl key={i} className="border-t border-border">
            {b.rows.map((row, j) => (
              <div key={j} className="border-b border-border py-2 sm:grid sm:grid-cols-[1fr_2fr] sm:gap-4">
                <dt className="font-medium">{inline(row[0])}</dt>
                <dd>
                  {row.slice(1).map((c, k) => c && (
                    <p key={k} className={k ? "text-sm text-muted-foreground" : undefined}>
                      {row.length > 2 && k > 0 && b.head[k + 1] ? `${b.head[k + 1]}: ` : ""}
                      {inline(c)}
                    </p>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        );
      })}
    </div>
  );
}
