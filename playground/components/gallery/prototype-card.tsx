import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Prototype } from "@/lib/prototypes";

function Thumbnail({ slug, title }: { slug: string; title: string }) {
  // Light/dark swap is pure CSS (dark: variant) so there is no flash on load.
  return (
    <>
      <Image
        src={`/thumbnails/${slug}.light.jpg`}
        alt={title}
        fill
        unoptimized
        sizes="(min-width: 640px) 33vw, 100vw"
        className="object-cover dark:hidden"
      />
      <Image
        src={`/thumbnails/${slug}.dark.jpg`}
        alt=""
        fill
        unoptimized
        sizes="(min-width: 640px) 33vw, 100vw"
        className="hidden object-cover dark:block"
      />
    </>
  );
}

export function PrototypeCard({ prototype: p }: { prototype: Prototype }) {
  return (
    <Link href={`/prototypes/${p.slug}`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
      <Card className="gap-0 overflow-hidden p-0 transition-colors group-hover:border-ring">
        <div className="relative aspect-[8/5] bg-muted">
          {p.hasThumbnail ? (
            <Thumbnail slug={p.slug} title={p.title} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              No preview yet
            </div>
          )}
        </div>
        <div className="space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate font-medium">{p.title}</h2>
            {p.hidden && <Badge variant="outline">Hidden</Badge>}
          </div>
          <p className="line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
          {p.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {p.tags.map((t) => (
                <Badge key={t} variant="secondary">{t}</Badge>
              ))}
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}
