import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Create account · Udah?" };

export default function SignUpPage() {
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-[22px]">Create your account</h1>
      <SignUpForm />
    </section>
  );
}
