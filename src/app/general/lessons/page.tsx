import RoomPage, { roomMetadata } from "../room-page";

export const metadata = roomMetadata("lessons");

export default function Page() {
  return <RoomPage slug="lessons" />;
}
