import { IonContent, IonPage } from "@ionic/react";
import type { LucideIcon } from "lucide-react";
import PageHeader from "./PageHeader";

type Props = { title: string; icon: LucideIcon; description: string };

export default function PendingPage({ title, icon: Icon, description }: Props) {
  return (
    <IonPage className="hbg-page">
      <PageHeader />
      <IonContent>
        <main className="hbg-main">
          <h1>{title}</h1>
          <section className="hbg-card hbg-pending">
            <Icon size={34} strokeWidth={1.4} aria-hidden="true" />
            <h2>En desarrollo</h2>
            <p>{description}</p>
          </section>
        </main>
      </IonContent>
    </IonPage>
  );
}
