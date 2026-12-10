import { Box, Grid, IconButton, Tooltip } from "@mui/material";
// import LayoutIcon from "../../../TextTranslation/SimplifiedEditor/layouts/LayoutIcon";
import { doI18n } from "pankosmia-lib/i18n";
import { useNavigate } from "react-router-dom";
import JuxtaSaveButton from "./JuxtaSaveButton";
import JuxtaNavigation from "./JuxtaNavigation";

function JuxtaEditorTools({
  metadata,
  isModified,
  onSave,
  canSave,
  showSaveButton = true,
  navigation,
  bcvRef,
  debugRef,
  i18nRef,
  currentProjectRef,
}) {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        position: "fixed",
        top: "48px",
        left: 0,
        right: 0,
        display: "flex",
        padding: 2,
      }}
    >
      <Grid
        container
        sx={{
          alignItems: "flex-start",
          width: "100%",
          justifyContent: "space-between",
        }}
      >
        <Box sx={{ display: "flex" }} gap={1}>
          {showSaveButton && (
            <JuxtaSaveButton
              onClick={onSave}
              disabled={!isModified || !canSave}
            />
          )}
        </Box>
        <JuxtaNavigation
          metadata={metadata}
          modified={isModified}
          {...navigation}
          bcvRef={bcvRef}
          debugRef={debugRef}
          i18nRef={i18nRef}
          currentProjectRef={currentProjectRef}
        />
        <Box display="flex" gap={1}>
          <Tooltip
            title={doI18n(
              "pages:core-local-workspace:button_edit",
              i18nRef.current,
              debugRef.current,
            )}
          >
            <IconButton
              disabled={isModified}
              /* enables redirection based on the page */
              onClick={() =>
                navigate({
                  pathname: "/",
                  search: "return-page=workspace",
                })
              }
            >
              {/* <LayoutIcon /> */}
            </IconButton>
          </Tooltip>
        </Box>
      </Grid>
    </Box>
  );
}

export default JuxtaEditorTools;
