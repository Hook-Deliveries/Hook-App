import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HookPageHeader } from "@/components/shared/HookPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";

/** Shown at checkout only once the cart is truly empty (any guest-cart merge has finished). */
export function EmptyCheckout() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: "#F1F1F3", paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 }}>
        <HookPageHeader title="Checkout" centered />
      </View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingBottom: Math.max(insets.bottom, 12) + 48 }}>
        <EmptyState
          art="cart"
          title="Your cart is empty"
          body="Add something you love from Hook Markets and it will be ready to check out here."
          action={{ label: "Discover products", onPress: () => router.replace("/(tabs)/discover") }}
          secondary={{ label: "View my cart", onPress: () => router.replace("/(app)/cart") }}
        />
      </View>
    </View>
  );
}
