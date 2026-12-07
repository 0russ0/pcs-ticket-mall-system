export default function SetupNotice() {
  return (
    <div className="card space-y-2">
      <h2 className="font-bold">Not set up yet</h2>
      <p className="text-sm text-gray-600">
        Charged &amp; Ready&apos;s database tables haven&apos;t been created yet. Nothing else in Bulldog Bank is affected.
        Once the setup step is done, this page will show device and battery data.
      </p>
    </div>
  );
}
