import Link from "next/link";

import { ar } from "@/messages/ar";
import { STUDENT_SIGN_IN, TEACHER_HOME } from "@/server/auth/routes";
import { Button } from "@/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-4xl font-bold">{ar.app.name}</h1>
        <p className="text-muted-foreground">{ar.app.description}</p>
      </div>
      <nav className="flex flex-col gap-3">
        <Button asChild size="lg" className="h-12 text-base">
          <Link href={STUDENT_SIGN_IN}>{ar.home.studentEntrance}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 text-base">
          <Link href={TEACHER_HOME}>{ar.home.teacherEntrance}</Link>
        </Button>
      </nav>
    </main>
  );
}
