export default function ExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Escape the global sidebar gutter (body has min-[901px]:pl-[184px]) so the
  // exam shell fills the viewport, matching imora's full-screen exam pattern.
  return (
    <div className="exam-shell flex flex-col min-h-screen w-screen min-[901px]:-ml-[184px]">
      {children}
    </div>
  );
}
