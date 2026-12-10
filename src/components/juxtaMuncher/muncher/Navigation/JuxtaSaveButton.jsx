import { IconButton } from "@mui/material";
import SaveIcon from "@mui/icons-material/Save";

/**
 * Presentational save button.
 * Usable inside the editor or anywhere in a consumer app:
 *   <JuxtaSaveButton onClick={() => editorRef.current?.save()} disabled={!modified} />
 */
function JuxtaSaveButton({ onClick, disabled = false, ...props }) {
  return (
    <IconButton
      onClick={() => {
        onClick?.();
      }}
      disabled={disabled}
      {...props}
    >
      <SaveIcon />
    </IconButton>
  );
}

export default JuxtaSaveButton;
