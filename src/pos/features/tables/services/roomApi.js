import { get } from "../../../services/axios";

// Rooms (hotel rooms with a booking in check-in) on takepos/fapi/tables.php (updated 3 Dec 2026; POS-9): hotel_enabled is the classic getRooms switch
// ("Hotel module is not enabled"), and rooms the getRooms list when Hotel is on (rooms_denied / rooms_error when the user may not see them). The
// classic-session takeposnew/api/tables.php?action=getRooms is no longer called. Hotel is off on newecuenta, so the rooms list has not been seen.

export const FLOOR_COUNT = 0;
export const ROOMS_PER_ROW = 7;

const loadTables = async () => (await get("/takepos/fapi/tables.php"))?.data ?? {};

export const fetchRooms = async () => {
    const d = await loadTables();
    if (!d.hotel_enabled) throw new Error("Rooms are not available: the Hotel module is not enabled.");
    if (d.rooms_denied) throw new Error(typeof d.rooms_denied === "string" ? d.rooms_denied : "You may not see the hotel rooms.");
    if (d.rooms_error) throw new Error(String(d.rooms_error));
    return d.rooms ?? [];
};

export const saveRoomStatuses = async () => {
    throw new Error("No backend endpoint exists for saving room statuses");
};

// true / false as the backend says; null when it cannot be read (the entry then stays, as before).
export const fetchHotelEnabled = async () => {
    try {
        const d = await loadTables();
        return typeof d.hotel_enabled === "boolean" ? d.hotel_enabled : null;
    } catch {
        return null;
    }
};
