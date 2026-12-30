import { ApplianceLibrary } from "@/components/dashboard/appliance-library";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">SolarOps NG</h1>
      <p className="mt-2 text-muted-foreground">
        Appliance library, stored on this device.
      </p>
      <ApplianceLibrary />
    </main>
  );
}
