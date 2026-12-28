import { useRef, type ReactNode } from "react";
import { Animated, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tekst } from "@/design/Grunnelementer";
import { farge, rom } from "@/design/tema";

const LINJE = 48;

/**
 * Rammen rundt hver fane: en stor tittel som ruller med innholdet, og som
 * dukker opp igjen i en smal linje øverst når den er rullet bort — så man
 * alltid ser hvor man er.
 */
export function Faneside({
  tittel,
  under,
  oppdaterer,
  onOppdater,
  children,
}: {
  tittel: string;
  /** Det som står under tittelen. */
  under?: ReactNode;
  oppdaterer?: boolean;
  onOppdater?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;
  const synlig = y.interpolate({ inputRange: [34, 62], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <View style={[stil.side, { paddingTop: insets.top }]}>
      <Animated.ScrollView
        contentContainerStyle={stil.innhold}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
          useNativeDriver: true,
        })}
        refreshControl={
          onOppdater ? (
            <RefreshControl
              refreshing={Boolean(oppdaterer)}
              onRefresh={onOppdater}
              tintColor={farge.granMyk}
              colors={[farge.gran]}
            />
          ) : undefined
        }
      >
        <View style={stil.hode}>
          <Tekst variant="mega" halvfet accessibilityRole="header">
            {tittel}
          </Tekst>
          {under}
        </View>
        {children}
      </Animated.ScrollView>

      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[stil.linje, { top: insets.top, opacity: synlig }]}
      >
        <Animated.View
          style={{
            transform: [
              {
                translateY: y.interpolate({
                  inputRange: [34, 74],
                  outputRange: [10, 0],
                  extrapolate: "clamp",
                }),
              },
            ],
          }}
        >
          <Tekst variant="mellom" numberOfLines={1}>
            {tittel}
          </Tekst>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const stil = StyleSheet.create({
  side: { flex: 1, backgroundColor: farge.kalk },
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.m },
  hode: { gap: rom.xs, paddingTop: rom.s, marginBottom: rom.s },
  linje: {
    position: "absolute",
    left: 0,
    right: 0,
    minHeight: LINJE,
    justifyContent: "center",
    paddingHorizontal: rom.l,
    backgroundColor: farge.kalk,
    borderBottomWidth: 1,
    borderBottomColor: farge.strek,
  },
});
