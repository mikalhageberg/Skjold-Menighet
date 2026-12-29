import { forwardRef, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Switch,
  Text,
  type TextProps,
  View,
  type ViewProps,
} from "react-native";
import { Inn, Trykk, useAvPa } from "./Bevegelse";
import { useTastaturFokus } from "./Tastatur";
import { farge, MAKS_MEGASKALA, MAKS_TITTELSKALA, radius, rom, skrift, storrelse, TREFF } from "./tema";

/* ── Tekst ───────────────────────────────────────────────────────────── */

type TekstProps = TextProps & {
  variant?: "mega" | "stor" | "mellom" | "brod" | "liten" | "etikett";
  farget?: "gran" | "myk" | "svak" | "messing" | "rod" | "papir";
  halvfet?: boolean;
};

export function Tekst({
  variant = "brod",
  farget = "gran",
  halvfet,
  style,
  ...resten
}: TekstProps) {
  const erDisplay = variant === "mega" || variant === "stor" || variant === "mellom";
  return (
    <Text
      // Titlene vokser med tekststørrelsen på telefonen, men mindre enn
      // brødteksten — se MAKS_TITTELSKALA.
      maxFontSizeMultiplier={
        variant === "mega" ? MAKS_MEGASKALA : erDisplay ? MAKS_TITTELSKALA : undefined
      }
      style={[
        {
          fontFamily: erDisplay
            ? halvfet
              ? skrift.displayHalvfet
              : skrift.display
            : halvfet
              ? skrift.tekstHalvfet
              : skrift.tekst,
          fontSize: storrelse[variant],
          lineHeight: erDisplay ? storrelse[variant] * 1.15 : storrelse[variant] * 1.5,
          color: {
            gran: farge.gran,
            myk: farge.granMyk,
            svak: farge.granSvak,
            messing: farge.messing,
            rod: farge.rod,
            papir: farge.papir,
          }[farget],
        },
        variant === "etikett" && {
          letterSpacing: 1.2,
          textTransform: "uppercase",
          fontFamily: skrift.tekstMedium,
        },
        style,
      ]}
      {...resten}
    />
  );
}

/* ── Knapper ─────────────────────────────────────────────────────────── */

type KnappProps = {
  tittel: string;
  onPress: () => void;
  variant?: "fylt" | "stille" | "fare";
  travel?: boolean;
  deaktivert?: boolean;
  fyllBredde?: boolean;
  /** Hold teksten på én linje. Får den ikke plass, krymper den i stedet for å brytes. */
  enLinje?: boolean;
};

export function Knapp({
  tittel,
  onPress,
  variant = "fylt",
  travel,
  deaktivert,
  fyllBredde,
  enLinje,
}: KnappProps) {
  const av = deaktivert || travel;
  return (
    <Trykk
      onPress={onPress}
      disabled={av}
      accessibilityRole="button"
      accessibilityLabel={tittel}
      accessibilityState={{ disabled: Boolean(av), busy: Boolean(travel) }}
      style={[
        stil.knapp,
        variant === "fylt" && stil.knappFylt,
        variant === "stille" && stil.knappStille,
        variant === "fare" && stil.knappFare,
        fyllBredde && { alignSelf: "stretch" },
        // Mens den jobber, beholder knappen fargen sin. Bare den som ikke
        // kan brukes, blir grå.
        deaktivert && stil.knappAv,
      ]}
    >
      {travel ? (
        <ActivityIndicator color={variant === "fylt" ? farge.papir : farge.gran} />
      ) : (
        <Text
          numberOfLines={enLinje ? 1 : undefined}
          adjustsFontSizeToFit={enLinje}
          style={[
            stil.knappTekst,
            variant === "fylt" ? { color: farge.papir } : { color: farge.gran },
            variant === "fare" && { color: farge.rod },
            deaktivert && { color: farge.granSvak },
          ]}
        >
          {tittel}
        </Text>
      )}
    </Trykk>
  );
}

/* ── Skjemafelt ──────────────────────────────────────────────────────── */

import { TextInput, type TextInputProps } from "react-native";

type FeltProps = TextInputProps & {
  etikett: string;
  hjelp?: string;
  feil?: string;
};

export const Felt = forwardRef<TextInput, FeltProps>(function Felt(
  { etikett, hjelp, feil, style, onFocus, onBlur, ...resten },
  ref,
) {
  // Hele feltet — etikett, hjelpetekst og feilmelding — skal fram over
  // tastaturet, ikke bare selve boksen man skriver i.
  const helhet = useRef<View>(null);
  const tastatur = useTastaturFokus();
  const [iFokus, settIFokus] = useState(false);
  const ring = useAvPa(iFokus);

  return (
    <View ref={helhet} style={{ gap: rom.xs }} collapsable={false}>
      <Tekst halvfet>{etikett}</Tekst>
      {hjelp ? (
        <Tekst variant="liten" farget="myk">
          {hjelp}
        </Tekst>
      ) : null}
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={etikett}
          placeholderTextColor={farge.granSvak}
          style={[stil.felt, feil ? { borderColor: farge.rod } : null, style]}
          onFocus={(e) => {
            if (helhet.current) tastatur?.fokus(helhet.current);
            settIFokus(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            settIFokus(false);
            onBlur?.(e);
          }}
          {...resten}
        />
        {/* Ringen toner inn rundt feltet man skriver i. */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            stil.ring,
            { opacity: ring },
            feil ? { borderColor: farge.rod } : null,
          ]}
        />
      </View>
      {feil ? (
        <Inn fra={-6}>
          <Tekst variant="liten" farget="rod">
            {feil}
          </Tekst>
        </Inn>
      ) : null}
    </View>
  );
});

/* ── Avkryssing ──────────────────────────────────────────────────────── */

/** Boksen med haken i. Fylles og haken spretter fram når den merkes. */
export function Hakeboks({ merket, rund }: { merket: boolean; rund?: boolean }) {
  const v = useAvPa(merket);
  return (
    <View style={[stil.boks, rund && stil.rund]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          stil.boksFyll,
          rund && stil.rund,
          { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] },
        ]}
      />
      <Animated.View
        style={{
          opacity: v,
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.2, 1] }) }],
        }}
      >
        <View style={stil.hake} />
      </Animated.View>
    </View>
  );
}

export function Avkryss({
  merket,
  onEndre,
  tekst,
  hjelp,
  rolle = "checkbox",
}: {
  merket: boolean;
  onEndre: (verdi: boolean) => void;
  tekst: string;
  hjelp?: string;
  /** «radio» når det er ett av flere valg — da sier skjermleseren det. */
  rolle?: "checkbox" | "radio";
}) {
  return (
    <Trykk
      dypde={0.985}
      onPress={() => onEndre(!merket)}
      accessibilityRole={rolle}
      accessibilityState={rolle === "radio" ? { selected: merket } : { checked: merket }}
      accessibilityLabel={tekst}
      // Én linje står midt på boksen; med hjelpetekst følger boksen øverste linje.
      style={[stil.avkryss, !hjelp && { alignItems: "center" }]}
    >
      <Hakeboks merket={merket} rund={rolle === "radio"} />
      <View style={{ flex: 1, gap: 2 }}>
        <Tekst>{tekst}</Tekst>
        {hjelp ? (
          <Tekst variant="liten" farget="myk">
            {hjelp}
          </Tekst>
        ) : null}
      </View>
    </Trykk>
  );
}

/* ── Bryter ──────────────────────────────────────────────────────────── */

/** For innstillinger som gjelder med en gang, uten en lagreknapp. */
export function Bryter({
  pa,
  onEndre,
  tekst,
  hjelp,
}: {
  pa: boolean;
  onEndre: (verdi: boolean) => void;
  tekst: string;
  hjelp?: string;
}) {
  return (
    <Trykk
      dypde={0.985}
      onPress={() => onEndre(!pa)}
      accessibilityRole="switch"
      accessibilityState={{ checked: pa }}
      accessibilityLabel={tekst}
      accessibilityHint={hjelp}
      style={stil.bryter}
    >
      <View style={stil.bryterrad}>
        <Tekst halvfet style={{ flex: 1 }}>
          {tekst}
        </Tekst>
        {/* Hele raden er trykkflaten. Selve bryteren viser bare tilstanden. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            value={pa}
            trackColor={{ false: farge.granLys, true: farge.gran }}
            thumbColor={farge.papir}
            ios_backgroundColor={farge.granLys}
          />
        </View>
      </View>
      {hjelp ? (
        <Tekst variant="liten" farget="myk">
          {hjelp}
        </Tekst>
      ) : null}
    </Trykk>
  );
}

/* ── Beskjeder ───────────────────────────────────────────────────────── */

export function Notis({
  tone = "noytral",
  children,
  ...resten
}: Omit<ViewProps, "style"> & { tone?: "noytral" | "fare" | "klar" }) {
  return (
    <Inn
      accessibilityLiveRegion="polite"
      {...resten}
      fra={8}
      style={[
        stil.notis,
        {
          backgroundColor: {
            noytral: farge.messingLys,
            fare: farge.rodLys,
            klar: farge.gronnLys,
          }[tone],
        },
      ]}
    >
      {children}
    </Inn>
  );
}

const stil = StyleSheet.create({
  knapp: {
    minHeight: TREFF + 4,
    paddingHorizontal: rom.xl,
    // Merkes bare med stor tekst — ved normal størrelse er det minstehøyden
    // som bestemmer. Uten den ligger teksten klistret mot kantene når den
    // har vokst til nesten hele knappens høyde.
    paddingVertical: rom.m,
    borderRadius: radius.knapp,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  knappFylt: { backgroundColor: farge.gran, borderColor: farge.gran },
  knappStille: { backgroundColor: farge.papir, borderColor: farge.strek },
  knappFare: { backgroundColor: "transparent", borderColor: farge.rod },
  knappAv: { backgroundColor: farge.strek, borderColor: farge.strek },
  knappTekst: {
    fontFamily: skrift.tekstHalvfet,
    fontSize: storrelse.brod,
    // Blir knappeteksten så stor at den må over to linjer, skal den stå
    // midt i knappen og ikke til venstre.
    textAlign: "center",
  },
  ring: { borderWidth: 2, borderColor: farge.gran, borderRadius: radius.knapp },
  felt: {
    minHeight: TREFF + 4,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    backgroundColor: farge.papir,
    paddingHorizontal: rom.l,
    paddingVertical: rom.m,
    fontFamily: skrift.tekst,
    fontSize: storrelse.brod,
    color: farge.gran,
  },
  avkryss: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rom.m,
    paddingVertical: rom.s,
    minHeight: TREFF,
  },
  bryter: { gap: rom.xs, paddingVertical: rom.s, minHeight: TREFF },
  bryterrad: { flexDirection: "row", alignItems: "center", gap: rom.m },
  boks: {
    width: 28,
    height: 28,
    borderRadius: radius.liten,
    borderWidth: 1.5,
    borderColor: farge.granMyk,
    backgroundColor: farge.papir,
    alignItems: "center",
    justifyContent: "center",
  },
  boksFyll: { backgroundColor: farge.gran, margin: -1.5, borderRadius: radius.liten },
  rund: { borderRadius: 14 },
  hake: {
    width: 8,
    height: 14,
    borderColor: farge.papir,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: "45deg" }],
    marginTop: -3,
  },
  notis: {
    borderRadius: radius.kort,
    padding: rom.l,
    gap: rom.xs,
  },
});
