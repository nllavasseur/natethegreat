const TITLES = /^(mr|mrs|ms|miss|dr)\.?$/i;

// "Jennifer L Alexander" -> "Jennifer", "Terri and Dave Kepes" -> "Terri and
// Dave", "Smith, John" -> "John". Empty when there's no usable first name.
export function customerFirstName(fullName: string) {
  const parts = String(fullName || "").replace(/\(.*?\)/g, " ").split(",").map((p) => p.trim()).filter(Boolean);
  const name = parts.length > 1 ? parts[1] : (parts[0] ?? "");
  const firsts = name
    .split(/\s*&\s*|\s*\+\s*|\s*\/\s*|\s+and\s+/i)
    .map((person) => {
      const words = person.split(/\s+/).filter(Boolean);
      const names = words.filter((w) => !TITLES.test(w));
      // "Mrs. Jones" only gives a last name.
      return names.length === 1 && words.length > 1 ? "" : (names[0] ?? "");
    })
    .filter((word) => word.replace(/[^\p{L}]/gu, "").length > 1)
    .map((word) => {
      const plain = word === word.toUpperCase() ? word.toLowerCase() : word;
      return plain.charAt(0).toUpperCase() + plain.slice(1);
    });
  return firsts.slice(0, 2).join(" and ");
}

export function contractEmailUrl(params: { to: string; customerName: string; sender: string; phone: string; email: string }) {
  const { to, customerName, sender, phone, email } = params;
  const subject = "Your fence estimate from Vasseur Fencing";
  const body = [
    `Hi ${customerFirstName(customerName) || "there"},`,
    "Thank you for the opportunity to put together an estimate for your fence. We know how much your property means to you, and we're truly grateful that you'd consider trusting us with it.",
    "I've attached your estimate for you to look over. It includes all materials, labor, and a 12-month workmanship warranty.",
    `Please take your time with it. If you have any questions, or there's anything you'd like to change, just reply to this email or call or text me at ${phone}. I'm always happy to talk it through.`,
    "When you're ready to move forward, let me know and we'll find a spot for you on our schedule. We'd be honored to build something you'll enjoy for years to come.",
    "Warm regards,",
    [sender, "Vasseur Fencing"].filter(Boolean).join("\r\n"),
    phone && `Phone: ${phone}`,
    email && `Email: ${email}`
  ].filter(Boolean).join("\r\n\r\n");
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
