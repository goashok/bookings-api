-- A guest's note for the venue on a booking: plain text, '' when there is none.
ALTER TABLE bookings ADD COLUMN note text NOT NULL DEFAULT '';
