import { IonIcon, IonText } from "@ionic/react";
import { flowerOutline } from "ionicons/icons";

export default function Brand() {
  return <IonText className="hbg-brand" color="primary"><IonIcon icon={flowerOutline}/> HBG Makeup</IonText>;
}
