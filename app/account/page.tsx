import { AccountScreen } from "@/components/account/account-screen";
import { PageHeader } from "@/components/shell/page-parts";

export default function Page() {
  return (
    <>
      <PageHeader title="Backup and account" />
      <AccountScreen />
    </>
  );
}
