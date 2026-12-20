import { IonIcon, IonText } from "@ionic/react";
import { flowerOutline } from "ionicons/icons";

export default function Brand({ inheritColor = false }: { inheritColor?: boolean }) {
  return <IonText className="hbg-brand" color={inheritColor ? undefined : "primary"}><IonIcon icon={flowerOutline}/> HBG Makeup</IonText>;
}
