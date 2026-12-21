import { useRouter } from "expo-router";
import { ArrangementSkjema } from "@/komponenter/ArrangementSkjema";

/** Nytt arrangement, eller en hel serie. Etterpå åpnes det man nettopp laget. */
export default function NyttArrangement() {
  const router = useRouter();
  return (
    <ArrangementSkjema
      fra="Admin"
      vedLagret={(id, antall) => router.replace(`/adm/${id}?opprettet=${antall}`)}
    />
  );
}
