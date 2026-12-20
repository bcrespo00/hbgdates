import { CalendarDays } from "lucide-react";
import PendingPage from "../components/PendingPage";

export default function Appointments() {
  return <PendingPage title="Mis citas" icon={CalendarDays}
    description="Aquí podrás consultar tu agenda y organizar las reservas de tus clientas." />;
}
