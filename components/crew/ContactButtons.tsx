import { PrimaryButton } from "@/components/ui";
import { customerFirstName } from "@/lib/contractEmail";
import { openInMaps } from "@/lib/maps";

export default function ContactButtons({ name, phone, address }: { name: string; phone: string; address: string }) {
  const digits = phone.replace(/[^0-9+]/g, "");
  const canCall = digits.length >= 7;
  const first = customerFirstName(name);
  const style = { paddingInline: 4 };
  return (
    <div className="grid grid-cols-3 gap-2">
      <PrimaryButton className="py-3" style={style} disabled={!canCall} onClick={() => window.location.assign(`tel:${digits}`)}>Call</PrimaryButton>
      <PrimaryButton className="py-3" style={style} disabled={!canCall} onClick={() => window.location.assign(`sms:${digits}?&body=${encodeURIComponent(first ? `Hi ${first}` : "Hi")}`)}>Message</PrimaryButton>
      <PrimaryButton className="py-3" style={style} disabled={!address.trim()} onClick={() => openInMaps(address)}>Navigate</PrimaryButton>
    </div>
  );
}
