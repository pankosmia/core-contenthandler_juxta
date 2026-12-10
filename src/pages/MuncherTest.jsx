import { Box } from "@mui/material";
import {
  currentProjectContext,
  bcvContext,
  debugContext,
  i18nContext,
  snippetContext,
  Header,
  AdvancedAppBar,
} from "pankosmia-rcl";
import { useContext, useState, useEffect, useRef } from "react";
import { getJson } from "pankosmia-lib/http";
import {
  JuxtaDraftingEditor,
  JuxtalinearViewerMuncher,
  JuxtaNavigation,
  useJuxtaNavigationContext,
} from "../components/juxtaMuncher/muncher";
import JuxtaSaveButton from "../components/juxtaMuncher/muncher/Navigation/JuxtaSaveButton";
import { WrapperNav } from "../components/juxtaMuncher/wrapperMuncher/WrapperNav";
import { enqueueSnackbar } from "notistack";
import { doI18n } from "pankosmia-lib/i18n";

export function MuncherTest() {
  const { bcvRef } = useContext(bcvContext);
  const { currentProjectRef } = useContext(currentProjectContext);
  const { debugRef } = useContext(debugContext);
  const { i18nRef } = useContext(i18nContext);
  const { snippetRef } = useContext(snippetContext);

  const [currentBurrito, setCurrentBurrito] = useState(null);
  const [modified, setModified] = useState(false);
  const navigation = useJuxtaNavigationContext();

  // Save button outside the editor
  const editorRef = useRef(null);

  useEffect(() => {
    async function getSummary() {
      if (currentProjectRef.current) {
        const projectPath = `${currentProjectRef.current.source}/${currentProjectRef.current.organization}/${currentProjectRef.current.project}`;
        const fullMetadataResponse = await getJson(
          `/api/burrito/metadata/summary/${projectPath}`,
        );
        if (fullMetadataResponse.ok) {
          const entry = fullMetadataResponse.json;
          setCurrentBurrito([projectPath, entry]);
        } else {
          enqueueSnackbar(
            `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${fullMetadataResponse.error?.reason ?? ""} ${fullMetadataResponse.status}`,
            { variant: "error" },
          );
        }
      }
    }

    getSummary();
  }, [currentProjectRef.current]);

  const metadata = currentBurrito && {
    local_path: currentBurrito[0],
    ...currentBurrito[1],
  };

  // Same rule as the editor: only local projects are writable
  const canSave = !!metadata?.local_path?.startsWith("_local_/_local_");

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
      }}
    >
      <Box sx={{ flexShrink: 0 }}>
        <Header
          titleKey={"pages:core-contenthandler_juxta:titleMuncherTest"}
          currentId="content"
          requireNet={false}
        />
      </Box>
      <AdvancedAppBar
        navigation={
          metadata && (
            <JuxtaNavigation
              metadata={metadata}
              modified={modified}
              {...navigation}
              bcvRef={bcvRef}
              debugRef={debugRef}
              i18nRef={i18nRef}
              currentProjectRef={currentProjectRef}
            />
          )
        }
      />
      <Box
        sx={{
          paddingLeft: 2,
          paddingTop: 2,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 1,
        }}
      >
        <WrapperNav flavor={"x-juxtalinear"} />
        <JuxtaSaveButton
          onClick={() => editorRef.current?.save()}
          disabled={!modified || !canSave}
        />
      </Box>

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "row",
        }}
      >
        {metadata && (
          <Box sx={{ flex: 1, margin: 2 }}>
            <JuxtalinearViewerMuncher
              key={metadata.local_path}
              metadata={metadata}
              bcvRef={bcvRef}
              debugRef={debugRef}
              i18nRef={i18nRef}
              snippetRef={snippetRef}
            />
          </Box>
        )}

        {metadata && (
          <Box sx={{ flex: 1, margin: 2 }}>
            <JuxtaDraftingEditor
              ref={editorRef}
              key={metadata.local_path}
              setModified={setModified}
              navigation={navigation}
              metadata={metadata}
              bcvRef={bcvRef}
              debugRef={debugRef}
              i18nRef={i18nRef}
              currentProjectRef={currentProjectRef}
              navigationEnable={false}
            />
          </Box>
        )}
      </Box>
    </Box>
  );
}
