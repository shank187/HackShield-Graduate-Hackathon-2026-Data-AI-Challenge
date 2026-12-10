import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-2xl font-semibold">This claim cannot be shown</h1>
      <p className="mt-2">
        <Link href="/claims/track">Enter its reference and access code</Link> to follow it.
      </p>
    </>
  );
}
