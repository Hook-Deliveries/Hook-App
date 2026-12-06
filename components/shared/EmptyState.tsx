import { Image } from "expo-image";
import { Pressable, Text, View } from "react-native";

/**
 * One picture per kind of emptiness, all from the same Icons8 style (3D Casual life) so every empty screen in the app
 * feels like part of one set. Pictures show the empty thing itself (an empty cart, an open box), never a person.
 */
const ART = {
  cart: require("@/assets/images/empty/cart.png"),
  orders: require("@/assets/images/empty/orders.png"),
  address: require("@/assets/images/empty/address.png"),
  saved: require("@/assets/images/empty/saved.png"),
  offers: require("@/assets/images/empty/offers.png"),
  locked: require("@/assets/images/empty/locked.png"),
  past: require("@/assets/images/empty/past.png"),
  credit: require("@/assets/images/empty/credit.png"),
  referrals: require("@/assets/images/empty/referrals.png"),
  noResults: require("@/assets/images/empty/no-results.png"),
} as const;

export type EmptyArt = keyof typeof ART;

type Action = { label: string; onPress: () => void };

/** A picture, a heading, one line of help and, if useful, the next step. `compact` is for small spots such as search. */
export function EmptyState({
  art,
  title,
  body,
  action,
  secondary,
  compact = false,
}: {
  art: EmptyArt;
  title: string;
  body?: string;
  action?: Action;
  secondary?: Action;
  compact?: boolean;
}) {
  const size = compact ? 92 : 148;
  return (
    <View className={`items-center ${compact ? "px-6 py-4" : "px-8 py-8"}`}>
      <Image
        source={ART[art]}
        contentFit="contain"
        style={{ width: size, height: size }}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      <Text className={`text-center font-black text-black ${compact ? "mt-3 text-[16px]" : "mt-5 text-[21px]"}`}>{title}</Text>
      {body ? (
        <Text className={`mt-2 max-w-[300px] text-center text-[#77777B] ${compact ? "text-[13px] leading-5" : "text-[14px] leading-[21px]"}`}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          className="mt-6 h-[50px] items-center justify-center self-stretch rounded-full bg-hook px-6 active:opacity-90"
        >
          <Text className="text-[15px] font-black text-black">{action.label}</Text>
        </Pressable>
      ) : null}
      {secondary ? (
        <Pressable accessibilityRole="button" onPress={secondary.onPress} hitSlop={8} className="mt-4">
          <Text className="text-[14px] font-bold text-[#111]">{secondary.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
