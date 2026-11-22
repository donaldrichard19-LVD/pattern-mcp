import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPrototype } from "@/lib/load-prototype";
import { siteUrl } from "@/lib/site";
import { getPublicPrototype, getPublicPrototypes, hasOgAssets } from "@/lib/prototypes";

export const dynamicParams = false; // unknown or private slugs: 404

export function generateStaticParams() {
  const slugs = getPublicPrototypes().map((p) => ({ slug: p.slug }));
  // Next requires at least one param when dynamicParams=false; a reserved slug 404s in the page.
  return slugs.length ? slugs : [{ slug: "_none" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const proto = getPublicPrototype(slug);
  if (!proto) return {};
  const og = hasOgAssets(slug);
  const image = og.image ? `/og/${slug}.png` : `/og/${slug}`;
  return {
    title: proto.title,
    description: proto.description,
    openGraph: {
      title: proto.title,
      description: proto.description,
      type: og.video ? "video.other" : "website",
      url: `/p/${slug}`,
      images: [{ url: image, width: 1200, height: 630, alt: proto.title }],
      ...(og.video
        ? { videos: [{ url: new URL(`/og/${slug}.mp4`, siteUrl()).toString(), width: 1200, height: 630, type: "video/mp4" }] }
        : {}),
    },
    twitter: { card: "summary_large_image", title: proto.title, description: proto.description, images: [image] },
  };
}

export default async function PublicPrototype({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getPublicPrototype(slug)) notFound();
  const Component = await loadPrototype(slug);
  if (!Component) notFound();
  return <Component />;
}
