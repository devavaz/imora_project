import RoomPage, { roomMetadata } from "../room-page";

export const metadata = roomMetadata("listening");

export default function Page() {
  return <RoomPage slug="listening" />;
}
