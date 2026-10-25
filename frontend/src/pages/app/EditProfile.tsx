import { useState } from "react";
import { toast } from "sonner";
import { ApiError, type Profile } from "../../api/client";
import { useUpdateProfile } from "../../api/queries";
import { Button, cx, Field, Input, Modal, Select } from "../../components/app/ui";
import { tidyName } from "../../lib/theme";
import { useSetPreferences } from "../../api/queries5";
import { BLOOD, EMOJIS, LANGUAGES } from "./AddMember";

export function EditProfileModal({ p, open, onClose }: { p: Profile; open: boolean; onClose: () => void }) {
  const update = useUpdateProfile(p.id);
  const [name, setName] = useState(p.display_name);
  const [avatar, setAvatar] = useState(p.avatar ?? "");
  const [blood, setBlood] = useState(p.blood_group ?? "");
  const [lang, setLang] = useState(p.home_language ?? "en");
  const prefs = useSetPreferences(p.id);

  const save = async () => {
    if (!name.trim()) return toast.error("Name can't be empty");
    try {
      await update.mutateAsync({ display_name: tidyName(name), avatar: avatar || null, blood_group: blood || null });
      if (p.window === "child" && lang !== p.home_language) await prefs.mutateAsync({ home_language: lang });
      toast.success("Profile updated");
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit profile">
      <div className="space-y-5">
        <Field label="Avatar">
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJIS.map((e) => (
              <button key={e} type="button" aria-label={`Avatar ${e}`} aria-pressed={avatar === e} onClick={() => setAvatar(e)}
                className={cx("grid aspect-square place-items-center rounded-xl text-[22px] transition-all", avatar === e ? "scale-105 bg-white/15 ring-2 ring-violet" : "bg-white/[0.04] hover:bg-white/[0.09]")}>
                {e}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Name" htmlFor="ep-name"><Input id="ep-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Blood group" htmlFor="ep-blood">
          <Select id="ep-blood" value={blood} onChange={(e) => setBlood(e.target.value)}>
            <option value="">Not sure</option>
            {BLOOD.map((b) => <option key={b}>{b}</option>)}
          </Select>
        </Field>
        {p.window === "child" && (
          <Field label="Language spoken at home" htmlFor="ep-lang" hint="Lessons and words in the child window show meanings in this language.">
            <Select id="ep-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
              {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={update.isPending || prefs.isPending} onClick={save}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}
