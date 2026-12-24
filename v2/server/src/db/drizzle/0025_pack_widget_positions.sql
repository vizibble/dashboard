-- Turn the old flow layout (sort_order + width) into explicit x/y positions, packing each
-- dashboard's widgets left to right into 12-column rows exactly as the grid rendered them.
DO $$
DECLARE
  w record;
  current_dashboard text := NULL;
  cursor_x int;
  row_y int;
  row_h int;
BEGIN
  FOR w IN
    SELECT id, dashboard_id, width, height
    FROM dashboard_widgets
    ORDER BY dashboard_id, sort_order, created_at
  LOOP
    IF current_dashboard IS DISTINCT FROM w.dashboard_id THEN
      current_dashboard := w.dashboard_id;
      cursor_x := 0; row_y := 0; row_h := 0;
    END IF;
    IF cursor_x + w.width > 12 THEN
      row_y := row_y + row_h; cursor_x := 0; row_h := 0;
    END IF;
    UPDATE dashboard_widgets SET x = cursor_x, y = row_y WHERE id = w.id;
    cursor_x := cursor_x + w.width;
    row_h := greatest(row_h, w.height);
  END LOOP;
END
$$;
