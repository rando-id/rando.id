// A DOM stand-in for the parts of `tamagui` the screens use, so the screens
// can be rendered under jsdom with @testing-library/react. Real Tamagui needs
// react-native-web plus its compiler config; the screens' logic (state,
// validation, hook wiring) does not depend on styling, so tests swap the
// primitives for plain elements. Layout/style props are dropped; event props
// are mapped to their DOM equivalents (onPress -> onClick, onChangeText ->
// onChange).
import { createContext, type ReactNode, useContext } from "react";

interface BoxProps {
	children?: ReactNode;
	onPress?: () => void;
}

function box({ children, onPress }: BoxProps) {
	return (
		<div onClick={onPress} role={onPress ? "button" : undefined}>
			{children}
		</div>
	);
}

export const YStack = box;
export const XStack = box;
export const ScrollView = box;
export const Separator = () => <hr />;
export const Text = ({ children }: { children?: ReactNode }) => <span>{children}</span>;
export const Paragraph = ({ children }: { children?: ReactNode }) => <p>{children}</p>;
export const Label = ({ children, htmlFor }: { children?: ReactNode; htmlFor?: string }) => (
	<label htmlFor={htmlFor}>{children}</label>
);

export const useTheme = () => ({ color: { val: "#000000" } });

export function Button({
	children,
	icon,
	onPress,
	disabled,
}: {
	children?: ReactNode;
	icon?: ReactNode;
	onPress?: () => void;
	disabled?: boolean;
}) {
	return (
		<button type="button" onClick={onPress} disabled={disabled}>
			{icon}
			{children}
		</button>
	);
}

export function Input({
	id,
	value,
	onChangeText,
	placeholder,
	secureTextEntry,
}: {
	id?: string;
	value?: string;
	onChangeText?: (v: string) => void;
	placeholder?: string;
	secureTextEntry?: boolean;
}) {
	return (
		<input
			id={id}
			value={value}
			placeholder={placeholder}
			type={secureTextEntry ? "password" : "text"}
			onChange={(e) => onChangeText?.(e.target.value)}
		/>
	);
}

const SelectContext = createContext<(v: string) => void>(() => {});

function SelectRoot({
	value,
	onValueChange,
	children,
}: {
	value?: string;
	onValueChange?: (v: string) => void;
	children?: ReactNode;
}) {
	return (
		<SelectContext.Provider value={(v) => onValueChange?.(v)}>
			<div data-testid="select" data-value={value}>
				{children}
			</div>
		</SelectContext.Provider>
	);
}

function SelectItem({ value, children }: { value: string; children?: ReactNode }) {
	const onChange = useContext(SelectContext);
	return (
		<button type="button" data-testid={`option-${value}`} onClick={() => onChange(value)}>
			{children}
		</button>
	);
}

const passthrough = ({ children }: { children?: ReactNode }) => <>{children}</>;

export const Select = Object.assign(SelectRoot, {
	Trigger: passthrough,
	Value: () => null,
	Content: passthrough,
	Viewport: passthrough,
	Item: SelectItem,
	ItemText: passthrough,
});
