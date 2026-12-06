import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, ScrollView, Text, View } from "react-native";

const BENEFITS: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; description: string }[] = [
  { icon: "cube-outline", title: "Track every order", description: "Follow each order from Market pickup to your door." },
  { icon: "location-outline", title: "Saved addresses", description: "Check out faster with your delivery details ready." },
  { icon: "heart-outline", title: "Products you love", description: "Keep the pieces you are still thinking about." },
  { icon: "pricetags-outline", title: "Negotiate prices", description: "Agree a better price directly with Hook Markets." },
];

/** What the Profile tab shows before sign-in: one calm picture, one clear action, and what an account gives you. */
export function SignedOutProfile({ bottomInset, onSignIn }: { bottomInset: number; onSignIn: () => void }) {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: bottomInset }}
    >
      <View className="items-center">
        <Image
          source={require("@/assets/images/signed-out-lock.png")}
          contentFit="contain"
          style={{ width: 150, height: 177 }}
          accessibilityIgnoresInvertColors
          accessible={false}
        />

        <Text className="mt-5 text-center text-[24px] font-black text-black">You&apos;re not signed in</Text>
        <Text className="mt-2 max-w-[300px] text-center text-[14px] leading-[21px] text-[#77777B]">
          Sign in to follow your orders, save delivery addresses and negotiate prices.
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in or create account"
          onPress={onSignIn}
          className="mt-6 h-[52px] w-full items-center justify-center rounded-full bg-hook active:opacity-90"
        >
          <Text className="text-[15px] font-black text-black">Sign in or create account</Text>
        </Pressable>
      </View>

      <Text className="mb-2 mt-9 px-1 text-[11px] font-bold uppercase tracking-[1.2px] text-[#8E8E93]">With a Hook account</Text>
      <View className="rounded-[22px] bg-white px-4">
        {BENEFITS.map((benefit, index) => (
          <View
            key={benefit.title}
            className={`flex-row items-center gap-3 py-3.5 ${index < BENEFITS.length - 1 ? "border-b border-[#EFEFF1]" : ""}`}
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-[#FFF6D6]">
              <Ionicons name={benefit.icon} size={19} color="#111" />
            </View>
            <View className="flex-1">
              <Text className="text-[15px] font-bold text-black">{benefit.title}</Text>
              <Text className="mt-0.5 text-[12px] leading-4 text-[#77777B]">{benefit.description}</Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
