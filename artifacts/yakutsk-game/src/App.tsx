import { useState } from "react";
import StartScreen from "@/pages/StartScreen";
import Game from "@/pages/Game";

function App() {
  const [started, setStarted] = useState(false);

  return (
    <div className="w-screen h-screen overflow-hidden bg-black">
      {!started ? (
        <StartScreen onStart={() => setStarted(true)} />
      ) : (
        <Game />
      )}
    </div>
  );
}

export default App;
