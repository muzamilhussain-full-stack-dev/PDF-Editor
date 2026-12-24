import { permanentRedirect } from "next/navigation";

// The old combined hub split into /guides (tool how-tos) and
// /blogs (daily trending posts). Individual posts keep their
// /blog/<slug> URLs; only this hub address moves.
export default function BlogHubRedirect() {
  permanentRedirect("/blogs");
}
