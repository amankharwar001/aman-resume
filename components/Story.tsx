import Words from "@/components/Words";
import { story } from "@/data/site";

/** The section about me. CSS darkens each word when the scroll gets there. */
export default function Story() {
  const head = story.title.split(" ").length, all = head + story.text.split(" ").length;
  return (
    <section className="story solid" id="me">
      <div>
        <h2><Words text={story.title} of={all} /></h2>
        <p><Words text={story.text} from={head} of={all} /></p>
      </div>
    </section>
  );
}
