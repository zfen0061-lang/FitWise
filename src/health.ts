import { z } from "zod";

const kg = z.number().min(30).max(200).multipleOf(0.1);
export const steps = [
  z.strictObject({ goal: z.enum(["lose", "keep", "gain"]) }),
  z.strictObject({ sex: z.enum(["f", "m"]), age: z.int().min(18).max(70) }),
  z.strictObject({ height: z.int().min(130).max(250), weight: kg, target: kg }),
  z.strictObject({ activity: z.enum(["low", "light", "medium", "high"]) }),
] as const;

export const profile = z.strictObject({
  ...steps[0].shape,
  ...steps[1].shape,
  ...steps[2].shape,
  ...steps[3].shape,
});
export type Profile = z.infer<typeof profile>;
export function mismatch(a: Partial<Profile>) {
  if (!a.weight || !a.target || !a.height) return;
  if (a.goal === "lose" && a.target >= a.weight)
    return "减重目标需要低于当前体重";
  if (a.goal === "gain" && a.target <= a.weight)
    return "增重目标需要高于当前体重";
  if (a.goal === "keep" && a.target !== a.weight)
    return "维持体重时，两项体重应相同";
}
export function calculate(input: Profile, now = new Date()) {
  const a = profile.parse(input);
  const reason = mismatch(a);
  if (reason) throw new Error(reason);
  const bmi = +(a.weight / (a.height / 100) ** 2).toFixed(1);
  // Accept measurements even when extrapolating the energy model would be inappropriate.
  if (
    a.age < 20 ||
    a.height < 140 ||
    a.height > 210 ||
    [a.weight, a.target].some((w) => {
      const ratio = w / (a.height / 100) ** 2;
      return ratio < 18.5 || ratio >= 35;
    })
  )
    return { bmi, mode: "habits" as const };
  const resting =
    10 * a.weight + 6.25 * a.height - 5 * a.age + (a.sex === "m" ? 5 : -161);
  const factor = { low: 1.2, light: 1.375, medium: 1.55, high: 1.725 }[
    a.activity
  ];
  const kcal = Math.round(
    resting * factor + { lose: -250, keep: 0, gain: 250 }[a.goal],
  );
  if (kcal < 1200) return { bmi, mode: "habits" as const };
  const weeks = Math.ceil(Math.round(Math.abs(a.weight - a.target) * 10) / 2.5);
  const date = new Date(now.getTime() + 8 * 3600000 + weeks * 604800000);
  return {
    bmi,
    kcal,
    weeks,
    date: date.toISOString().slice(0, 10),
    factor,
    resting: Math.round(resting),
  };
}
