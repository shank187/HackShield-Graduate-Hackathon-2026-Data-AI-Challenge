import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Claim not found</h1>
      <p className="mt-2">
        Check the claim ID, or <Link href="/reviews">go back to the queue</Link>.
      </p>
    </>
  );
}
