import RoomPage, { roomMetadata } from "../room-page";

export const metadata = roomMetadata("words");

export default function Page() {
  return <RoomPage slug="words" />;
}
