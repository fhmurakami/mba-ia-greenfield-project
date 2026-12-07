import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in – StreamTube",
  description: "Sign in to your StreamTube account",
};

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-background p-4">
      <LoginForm />
    </main>
  );
}
