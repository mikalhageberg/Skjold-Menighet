import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Inn } from "./Bevegelse";
import { farge, rom, skygge } from "./tema";

/**
 * Knappene som står fast nederst på skjermen. Det viktigste man kan gjøre,
 * skal være synlig uten å bla — den som leter etter «Meld meg på», skal
 * ikke måtte vite at den ligger lenger ned.
 */
export function Bunnlinje({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Inn fra={60} style={[stil.linje, { paddingBottom: Math.max(insets.bottom, rom.m) }, style]}>
      {children}
    </Inn>
  );
}

const stil = StyleSheet.create({
  linje: {
    gap: rom.m,
    paddingHorizontal: rom.l,
    paddingTop: rom.m,
    backgroundColor: farge.papir,
    ...skygge.linje,
  },
});
