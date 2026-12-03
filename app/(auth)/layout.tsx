export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <header className="flex flex-col gap-1">
        <p className="text-3xl font-bold">Udah?</p>
        <p className="text-muted-foreground">Taken your meds yet?</p>
      </header>
      {children}
    </main>
  );
}
