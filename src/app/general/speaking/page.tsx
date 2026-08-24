import RoomPage, { roomMetadata } from "../room-page";

export const metadata = roomMetadata("speaking");

export default function Page() {
  return <RoomPage slug="speaking" />;
}
