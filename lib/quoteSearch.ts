// What a search looks at on a quote, most important first. Used by the Quotes
// page and by the lists that pick a quote for the calendar.
export function quoteSearchFields(query: string) {
  // One or two letters match names only; nearly every quote has some address
  // or style word starting with them.
  const namesOnly = /^\p{L}{1,2}$/u.test(query);
  // Any run of phone digits works, such as the last four.
  const phoneDigits = /^[\d\s()+.-]{3,}$/.test(query) ? query.replace(/\D/g, "") : "";
  return (c: any) => {
    if (namesOnly) return [c.customerName || c.title];
    const phone = String(c.phoneNumber || "").replace(/\D/g, "");
    return [
      c.customerName,
      c.estimateTitle,
      c.projectAddress,
      phoneDigits.length >= 3 && phone.includes(phoneDigits) ? query : c.phoneNumber,
      c.styleLabel,
      c.style,
      c.material,
      c.status,
      c.scheduledAt,
      c.startDate,
      c.installDate
    ];
  };
}
