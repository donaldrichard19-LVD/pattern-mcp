import { notFound } from "next/navigation";

// Fallback only: real prototypes have their own folder and win over this route.
export default function UnknownPrototype() {
  notFound();
}
