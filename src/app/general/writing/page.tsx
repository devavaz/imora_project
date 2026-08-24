import RoomPage, { roomMetadata } from "../room-page";

export const metadata = roomMetadata("writing");

export default function Page() {
  return <RoomPage slug="writing" />;
}
