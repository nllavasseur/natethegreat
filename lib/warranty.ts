export type WarrantyPart = { title: string; lines: string[]; isList?: boolean };

// What a warranty email has to say in its subject, so it can be found.
export const WARRANTY_SUBJECT = "Warranty Request";
export const WARRANTY_TITLE = "One Year Workmanship Warranty";

// Page 2 of a contract to sign. A copy is kept with each contract, so changing this
// never changes one that's already out. email: whoever the contract is from.
export const warrantyFor = (email: string): WarrantyPart[] => [
  { title: "Our Promise", lines: ["Vasseur Fencing stands behind the quality of our work. For one year from the day your fence is finished, if any part of it fails because of how we built it, we will repair it at no charge to you."] },
  {
    title: "What's Covered",
    isList: true,
    lines: [
      "Posts that lean or come loose because of how they were set.",
      "Rails, pickets or panels that come loose because of how they were fastened.",
      "Minor gate adjustments, like a gate that sags, rubs or won't latch. We'll get to these as our schedule allows, so it may not be right away."
    ]
  },
  {
    title: "What's Not Covered",
    isList: true,
    lines: [
      "Weather: damage from wind, storms, hail, snow, ice, heavy rain, or ground that shifts, washes out or freezes.",
      "Natural disasters: tornadoes, floods, fires, lightning, earthquakes, fallen trees or limbs, and similar events.",
      "Material defects: problems with the materials themselves. Those go by the manufacturer's warranty, if there is one. Wood also cracks, warps, twists, shrinks and changes color as it dries, which is normal.",
      "Outside damage: vehicles, lawn equipment, pets and other animals, vandalism, neighbors, or work done by anyone else.",
      "Changes and wear: changes or repairs by others, anything hung on or attached to the fence, and normal wear over time."
    ]
  },
  {
    title: "How to Make a Request",
    lines: [
      `Warranty requests must be sent by email, within the year, to ${email}. Put "${WARRANTY_SUBJECT}" in the subject line, and include your name, address, what's wrong, and photos.`,
      "Please give us the chance to look at it and fix it before anyone else works on it."
    ]
  },
  { title: "Good to Know", lines: ["This warranty covers the fence built under the contract it came with, at that address. You may have other rights under Ohio law."] }
];

// What someone wrote, without the email they were answering.
export const newWords = (body: string) => body.split(/\n\s*(?:On [^\n]*(?:\n[^\n]*)?wrote:|-{2,} ?Original Message|From: [^\n]+\n(?:Sent|Date): )/i)[0].replace(/\n(?:>[^\n]*\n?)+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
