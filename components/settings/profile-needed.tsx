import Link from "next/link";

import { Notice } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";

export function ProfileNeeded({ text }: { text: string }) {
  return (
    <Notice>
      <p className="mb-4">{text}</p>
      <Button asChild>
        <Link href="/settings">Set up profile</Link>
      </Button>
    </Notice>
  );
}
