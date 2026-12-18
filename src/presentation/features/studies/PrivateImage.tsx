import Image from "@tiptap/extension-image";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { useEffect, useState } from "react";
import { useServices } from "../../ServicesContext";

function View({ node }: NodeViewProps) {
  const { imageURL } = useServices();

  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    const load = () => {
      void imageURL(String(node.attrs.src))
        .then((url) => {
          if (active) setSrc(url);
        })
        .catch(() => setSrc(""));
    };
    load();
    const timer = setInterval(load, 90000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [node.attrs.src]);
  return (
    <NodeViewWrapper>
      {src ? (
        <img src={src} alt="資料画像" />
      ) : (
        <p>画像の閲覧権限がないか、読み込み中です。</p>
      )}
    </NodeViewWrapper>
  );
}
export const PrivateImage = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(View);
  },
});
