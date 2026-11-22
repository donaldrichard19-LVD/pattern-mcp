"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Prototype } from "@/lib/prototypes";
import { collectTags, filterPrototypes } from "./filter";
import { PrototypeCard } from "./prototype-card";

export function Gallery({ prototypes }: { prototypes: Prototype[] }) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const tags = useMemo(() => collectTags(prototypes, showHidden), [prototypes, showHidden]);
  const visible = useMemo(
    () => filterPrototypes(prototypes, { query, tag, showHidden }),
    [prototypes, query, tag, showHidden],
  );
  const hiddenCount = prototypes.filter((p) => p.hidden).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Input
          type="search"
          placeholder="Search"
          aria-label="Search prototypes"
          className="h-11"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {hiddenCount > 0 && (
          <div className="flex h-11 shrink-0 items-center gap-2">
            <Switch id="show-hidden" checked={showHidden} onCheckedChange={setShowHidden} />
            <Label htmlFor="show-hidden" className="text-sm">Hidden</Label>
          </div>
        )}
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? null : t)}
              className="flex min-h-11 items-center"
            >
              <Badge variant={tag === t ? "default" : "secondary"} className="px-3 py-1 text-sm">{t}</Badge>
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Nothing here.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => (
            <PrototypeCard key={p.slug} prototype={p} />
          ))}
        </div>
      )}
    </div>
  );
}
